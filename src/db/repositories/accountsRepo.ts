import { newId, nowIso, type DbClient } from '@/db/types';
import { addMinor, multiplyMinorByQty, subtractMinor } from '@/lib/money';
import { enqueueSyncOperation, logAudit } from './auditAndSync';

export async function listCustomers(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    credit_limit_minor: number;
    udhaar_balance_minor: number;
    due_date: string | null;
  }>(
    `SELECT c.id, c.name, c.phone, c.email, c.address, c.credit_limit_minor,
            COALESCE(u.balance_minor, 0) as udhaar_balance_minor, u.due_date
     FROM customers c
     LEFT JOIN udhaar_accounts u ON u.customer_id = c.id AND u.shop_id = c.shop_id
     WHERE c.shop_id = ? AND c.is_archived = 0
     ORDER BY c.name ASC`,
    [shopId],
  );
}

export async function createCustomer(
  db: DbClient,
  shopId: string,
  input: { name: string; phone?: string; email?: string; address?: string; creditLimitMinor?: number },
  userId?: string | null,
): Promise<string> {
  const id = newId();
  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO customers (id, shop_id, name, phone, email, address, credit_limit_minor, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [id, shopId, input.name.trim(), input.phone?.trim() || null, input.email?.trim() || null, input.address?.trim() || null, Math.max(0, Math.trunc(input.creditLimitMinor ?? 0)), ts, ts],
    );
    await tx.execute(
      `INSERT INTO udhaar_accounts (id, shop_id, customer_id, balance_minor, status, created_at, updated_at)
       VALUES (?, ?, ?, 0, 'settled', ?, ?)`,
      [newId(), shopId, id, ts, ts],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: 'customer.created',
      entityType: 'customer',
      entityId: id,
      details: { name: input.name },
    });
    await enqueueSyncOperation(tx, {
      shopId,
      entityType: 'customer',
      entityId: id,
      operationType: 'insert',
      payload: { name: input.name, phone: input.phone },
    });
  });
  return id;
}

export async function recordUdhaarPayment(
  db: DbClient,
  input: {
    shopId: string;
    customerId: string;
    amountMinor: number;
    paymentMethod: string;
    note?: string;
    userId?: string | null;
  },
): Promise<number> {
  const amount = Math.trunc(input.amountMinor);
  if (amount <= 0) throw new Error('Payment amount must be greater than zero.');
  const ts = nowIso();
  let newBalance = 0;

  await db.transaction(async (tx) => {
    const accRows = await tx.select<{ id: string; balance_minor: number }>(
      `SELECT id, balance_minor FROM udhaar_accounts WHERE shop_id = ? AND customer_id = ?`,
      [input.shopId, input.customerId],
    );
    if (!accRows[0]) throw new Error('Customer Udhaar account not found.');

    const currentBalance = Number(accRows[0].balance_minor);
    newBalance = Math.max(0, subtractMinor(currentBalance, amount));
    const status = newBalance === 0 ? 'settled' : 'active';

    await tx.execute(
      `UPDATE udhaar_accounts SET balance_minor = ?, status = ?, updated_at = ? WHERE id = ?`,
      [newBalance, status, ts, accRows[0].id],
    );

    const paymentId = newId();
    await tx.execute(
      `INSERT INTO customer_payments (id, shop_id, customer_id, amount_minor, payment_method, note, user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [paymentId, input.shopId, input.customerId, amount, input.paymentMethod, input.note?.trim() || null, input.userId ?? null, ts],
    );

    await tx.execute(
      `INSERT INTO udhaar_transactions
       (id, account_id, shop_id, tx_type, amount_minor, balance_after_minor, reference_id, note, user_id, created_at)
       VALUES (?, ?, ?, 'payment', ?, ?, ?, ?, ?, ?)`,
      [newId(), accRows[0].id, input.shopId, -amount, newBalance, paymentId, input.note?.trim() || 'Payment received', input.userId ?? null, ts],
    );

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      action: 'udhaar.payment_received',
      entityType: 'customer',
      entityId: input.customerId,
      details: { amountMinor: amount, balanceAfterMinor: newBalance },
    });

    await enqueueSyncOperation(tx, {
      shopId: input.shopId,
      entityType: 'udhaar_transaction',
      entityId: paymentId,
      operationType: 'ledger',
      payload: { customerId: input.customerId, amountMinor: amount, balanceAfterMinor: newBalance },
    });
  });

  return newBalance;
}

export async function listUdhaarTransactions(db: DbClient, shopId: string, customerId?: string) {
  if (customerId) {
    return db.select<{
      id: string;
      customer_name: string;
      tx_type: string;
      amount_minor: number;
      balance_after_minor: number;
      note: string | null;
      created_at: string;
    }>(
      `SELECT t.id, c.name as customer_name, t.tx_type, t.amount_minor, t.balance_after_minor, t.note, t.created_at
       FROM udhaar_transactions t
       JOIN udhaar_accounts a ON a.id = t.account_id
       JOIN customers c ON c.id = a.customer_id
       WHERE t.shop_id = ? AND a.customer_id = ?
       ORDER BY t.created_at DESC`,
      [shopId, customerId],
    );
  }
  return db.select<{
    id: string;
    customer_name: string;
    tx_type: string;
    amount_minor: number;
    balance_after_minor: number;
    note: string | null;
    created_at: string;
  }>(
    `SELECT t.id, c.name as customer_name, t.tx_type, t.amount_minor, t.balance_after_minor, t.note, t.created_at
     FROM udhaar_transactions t
     JOIN udhaar_accounts a ON a.id = t.account_id
     JOIN customers c ON c.id = a.customer_id
     WHERE t.shop_id = ?
     ORDER BY t.created_at DESC LIMIT 100`,
    [shopId],
  );
}

export async function listSuppliers(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    outstanding_minor: number;
  }>(
    `SELECT s.id, s.name, s.contact_person, s.phone, s.email, s.address,
            COALESCE((SELECT SUM(balance_minor) FROM purchases p WHERE p.supplier_id = s.id AND p.shop_id = s.shop_id), 0) as outstanding_minor
     FROM suppliers s
     WHERE s.shop_id = ? AND s.is_archived = 0
     ORDER BY s.name ASC`,
    [shopId],
  );
}

export async function createSupplier(
  db: DbClient,
  shopId: string,
  input: { name: string; contactPerson?: string; phone?: string; email?: string; address?: string },
  userId?: string | null,
): Promise<string> {
  const id = newId();
  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO suppliers (id, shop_id, name, contact_person, phone, email, address, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [id, shopId, input.name.trim(), input.contactPerson?.trim() || null, input.phone?.trim() || null, input.email?.trim() || null, input.address?.trim() || null, ts, ts],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: 'supplier.created',
      entityType: 'supplier',
      entityId: id,
      details: { name: input.name },
    });
  });
  return id;
}

export async function createPurchase(
  db: DbClient,
  input: {
    shopId: string;
    supplierId: string;
    productId: string;
    quantity: number;
    unitCostMinor: number;
    paidMinor: number;
    note?: string;
    userId?: string | null;
  },
): Promise<{ purchaseId: string; referenceNumber: string }> {
  const qty = Math.trunc(input.quantity);
  if (qty <= 0) throw new Error('Purchase quantity must be at least 1.');
  const unitCost = Math.max(0, Math.trunc(input.unitCostMinor));
  const totalMinor = multiplyMinorByQty(unitCost, qty);
  const paidMinor = Math.max(0, Math.trunc(input.paidMinor));
  const balanceMinor = Math.max(0, subtractMinor(totalMinor, paidMinor));
  const purchaseId = newId();
  const ts = nowIso();
  let referenceNumber = '';

  await db.transaction(async (tx) => {
    const cntRows = await tx.select<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM purchases WHERE shop_id = ?`, [input.shopId]);
    referenceNumber = `PO-${String(Number(cntRows[0]?.cnt ?? 0) + 1).padStart(5, '0')}`;

    const prodRows = await tx.select<{ name: string }>(`SELECT name FROM products WHERE id = ? AND shop_id = ?`, [input.productId, input.shopId]);
    if (!prodRows[0]) throw new Error('Selected product not found.');

    await tx.execute(
      `INSERT INTO purchases (id, shop_id, supplier_id, reference_number, total_minor, paid_minor, balance_minor, status, note, user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?, ?)`,
      [purchaseId, input.shopId, input.supplierId, referenceNumber, totalMinor, paidMinor, balanceMinor, input.note?.trim() || null, input.userId ?? null, ts, ts],
    );

    await tx.execute(
      `INSERT INTO purchase_items (id, purchase_id, product_id, product_name, quantity, unit_cost_minor, line_total_minor, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId(), purchaseId, input.productId, prodRows[0].name, qty, unitCost, totalMinor, ts],
    );

    const invRows = await tx.select<{ quantity: number }>(`SELECT quantity FROM inventory WHERE shop_id = ? AND product_id = ?`, [input.shopId, input.productId]);
    const newStock = Number(invRows[0]?.quantity ?? 0) + qty;
    await tx.execute(`UPDATE inventory SET quantity = ?, updated_at = ? WHERE shop_id = ? AND product_id = ?`, [newStock, ts, input.shopId, input.productId]);

    await tx.execute(
      `INSERT INTO inventory_movements (id, shop_id, product_id, movement_type, quantity_delta, quantity_after, reference_type, reference_id, note, user_id, created_at)
       VALUES (?, ?, ?, 'purchase', ?, ?, 'purchase', ?, ?, ?, ?)`,
      [newId(), input.shopId, input.productId, qty, newStock, purchaseId, `Purchase ${referenceNumber}`, input.userId ?? null, ts],
    );

    if (paidMinor > 0) {
      await tx.execute(
        `INSERT INTO supplier_payments (id, shop_id, supplier_id, purchase_id, amount_minor, payment_method, note, user_id, created_at)
         VALUES (?, ?, ?, ?, ?, 'cash', ?, ?, ?)`,
        [newId(), input.shopId, input.supplierId, purchaseId, paidMinor, `Initial payment for ${referenceNumber}`, input.userId ?? null, ts],
      );
    }

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      action: 'purchase.received',
      entityType: 'purchase',
      entityId: purchaseId,
      details: { referenceNumber, totalMinor, paidMinor, balanceMinor },
    });
  });

  return { purchaseId, referenceNumber };
}

export async function listPurchases(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    reference_number: string;
    supplier_name: string;
    total_minor: number;
    paid_minor: number;
    balance_minor: number;
    status: string;
    created_at: string;
  }>(
    `SELECT p.id, p.reference_number, s.name as supplier_name, p.total_minor, p.paid_minor, p.balance_minor, p.status, p.created_at
     FROM purchases p
     JOIN suppliers s ON s.id = p.supplier_id
     WHERE p.shop_id = ?
     ORDER BY p.created_at DESC LIMIT 100`,
    [shopId],
  );
}

export async function paySupplierBalance(
  db: DbClient,
  input: { shopId: string; supplierId: string; amountMinor: number; note?: string; userId?: string | null },
): Promise<void> {
  let remaining = Math.trunc(input.amountMinor);
  if (remaining <= 0) throw new Error('Payment amount must be greater than zero.');
  const ts = nowIso();

  await db.transaction(async (tx) => {
    const openPurchases = await tx.select<{ id: string; paid_minor: number; balance_minor: number }>(
      `SELECT id, paid_minor, balance_minor FROM purchases WHERE shop_id = ? AND supplier_id = ? AND balance_minor > 0 ORDER BY created_at ASC`,
      [input.shopId, input.supplierId],
    );

    await tx.execute(
      `INSERT INTO supplier_payments (id, shop_id, supplier_id, amount_minor, payment_method, note, user_id, created_at)
       VALUES (?, ?, ?, ?, 'cash', ?, ?, ?)`,
      [newId(), input.shopId, input.supplierId, remaining, input.note?.trim() || 'Supplier payment', input.userId ?? null, ts],
    );

    for (const po of openPurchases) {
      if (remaining <= 0) break;
      const apply = Math.min(remaining, Number(po.balance_minor));
      await tx.execute(
        `UPDATE purchases SET paid_minor = ?, balance_minor = ?, updated_at = ? WHERE id = ?`,
        [addMinor(Number(po.paid_minor), apply), subtractMinor(Number(po.balance_minor), apply), ts, po.id],
      );
      remaining = subtractMinor(remaining, apply);
    }

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      action: 'supplier.payment_sent',
      entityType: 'supplier',
      entityId: input.supplierId,
      details: { amountMinor: input.amountMinor },
    });
  });
}
