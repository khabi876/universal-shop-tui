import { newId, nowIso, type DbClient } from '@/db/types';
import { addMinor, applyBasisPoints, multiplyMinorByQty, subtractMinor } from '@/lib/money';
import { enqueueSyncOperation, logAudit } from './auditAndSync';

export interface SaleCartItem {
  productId: string;
  quantity: number;
  discountMinor?: number;
}

export interface CreateSaleInput {
  shopId: string;
  items: SaleCartItem[];
  customerId?: string | null;
  discountMinor?: number;
  taxBps?: number;
  paidMinor: number;
  paymentMethod: 'cash' | 'card' | 'bank_transfer' | 'udhaar' | 'mixed';
  dueDate?: string | null;
  note?: string | null;
  idempotencyKey?: string;
  userId?: string | null;
  terminalId?: string | null;
}

export interface SaleRow {
  id: string;
  shop_id: string;
  receipt_number: string;
  customer_id: string | null;
  customer_name?: string | null;
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  paid_minor: number;
  balance_minor: number;
  payment_method: string;
  status: string;
  note: string | null;
  created_at: string;
}

export async function createSale(db: DbClient, input: CreateSaleInput): Promise<{ saleId: string; receiptNumber: string; totalMinor: number; balanceMinor: number }> {
  if (input.items.length === 0) throw new Error('Cart is empty. Add at least one product.');
  const ts = nowIso();
  const saleId = newId();
  const idempotencyKey = input.idempotencyKey ?? newId();

  // Duplicate sale prevention
  const existing = await db.select<{ id: string; receipt_number: string; total_minor: number; balance_minor: number }>(
    `SELECT id, receipt_number, total_minor, balance_minor FROM sales WHERE idempotency_key = ?`,
    [idempotencyKey],
  );
  if (existing[0]) {
    return {
      saleId: existing[0].id,
      receiptNumber: existing[0].receipt_number,
      totalMinor: Number(existing[0].total_minor),
      balanceMinor: Number(existing[0].balance_minor),
    };
  }

  let receiptNumber = '';
  let totalMinor = 0;
  let balanceMinor = 0;

  await db.transaction(async (tx) => {
    const countRows = await tx.select<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM sales WHERE shop_id = ?`, [input.shopId]);
    receiptNumber = `INV-${String(Number(countRows[0]?.cnt ?? 0) + 1).padStart(5, '0')}`;

    const resolvedLines: Array<{
      productId: string;
      name: string;
      sku: string;
      qty: number;
      unitPriceMinor: number;
      costPriceMinor: number;
      discountMinor: number;
      lineTotalMinor: number;
      currentStock: number;
    }> = [];

    let subtotalMinor = 0;
    for (const item of input.items) {
      const qty = Math.trunc(item.quantity);
      if (qty <= 0) throw new Error('Item quantity must be at least 1.');

      const pRows = await tx.select<{
        id: string;
        name: string;
        sku: string;
        selling_price_minor: number;
        purchase_price_minor: number;
        stock_qty: number;
      }>(
        `SELECT p.id, p.name, p.sku, p.selling_price_minor, p.purchase_price_minor, COALESCE(i.quantity, 0) as stock_qty
         FROM products p
         LEFT JOIN inventory i ON i.product_id = p.id AND i.shop_id = p.shop_id
         WHERE p.id = ? AND p.shop_id = ? AND p.is_archived = 0`,
        [item.productId, input.shopId],
      );
      const prod = pRows[0];
      if (!prod) throw new Error('One of the products in the cart no longer exists.');

      const currentStock = Number(prod.stock_qty);
      if (currentStock < qty) {
        throw new Error(`Insufficient stock for "${prod.name}". Available: ${currentStock}, requested: ${qty}.`);
      }

      const unitPrice = Number(prod.selling_price_minor);
      const costPrice = Number(prod.purchase_price_minor);
      const lineDisc = Math.max(0, Math.trunc(item.discountMinor ?? 0));
      const grossLine = multiplyMinorByQty(unitPrice, qty);
      const lineTotal = Math.max(0, subtractMinor(grossLine, lineDisc));
      subtotalMinor = addMinor(subtotalMinor, lineTotal);

      resolvedLines.push({
        productId: prod.id,
        name: prod.name,
        sku: prod.sku,
        qty,
        unitPriceMinor: unitPrice,
        costPriceMinor: costPrice,
        discountMinor: lineDisc,
        lineTotalMinor: lineTotal,
        currentStock,
      });
    }

    const orderDiscountMinor = Math.max(0, Math.trunc(input.discountMinor ?? 0));
    const discountedSubtotal = Math.max(0, subtractMinor(subtotalMinor, orderDiscountMinor));
    const taxMinor = input.taxBps ? applyBasisPoints(discountedSubtotal, Math.trunc(input.taxBps)) : 0;
    totalMinor = addMinor(discountedSubtotal, taxMinor);
    const paidMinor = Math.max(0, Math.trunc(input.paidMinor));
    balanceMinor = Math.max(0, subtractMinor(totalMinor, paidMinor));

    if (balanceMinor > 0 && !input.customerId) {
      throw new Error('Select a customer to record a credit (Udhaar) balance.');
    }

    await tx.execute(
      `INSERT INTO sales
       (id, shop_id, receipt_number, customer_id, user_id, terminal_id, subtotal_minor, discount_minor, tax_minor, total_minor, paid_minor, balance_minor, payment_method, status, idempotency_key, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)`,
      [
        saleId,
        input.shopId,
        receiptNumber,
        input.customerId ?? null,
        input.userId ?? null,
        input.terminalId ?? null,
        subtotalMinor,
        orderDiscountMinor,
        taxMinor,
        totalMinor,
        paidMinor,
        balanceMinor,
        input.paymentMethod,
        idempotencyKey,
        input.note?.trim() || null,
        ts,
        ts,
      ],
    );

    for (const line of resolvedLines) {
      await tx.execute(
        `INSERT INTO sale_items
         (id, sale_id, product_id, product_name, sku, quantity, unit_price_minor, cost_price_minor, discount_minor, line_total_minor, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          saleId,
          line.productId,
          line.name,
          line.sku,
          line.qty,
          line.unitPriceMinor,
          line.costPriceMinor,
          line.discountMinor,
          line.lineTotalMinor,
          ts,
        ],
      );

      const newStock = line.currentStock - line.qty;
      await tx.execute(
        `UPDATE inventory SET quantity = ?, updated_at = ? WHERE shop_id = ? AND product_id = ?`,
        [newStock, ts, input.shopId, line.productId],
      );

      await tx.execute(
        `INSERT INTO inventory_movements
         (id, shop_id, product_id, movement_type, quantity_delta, quantity_after, reference_type, reference_id, note, user_id, terminal_id, created_at)
         VALUES (?, ?, ?, 'sale', ?, ?, 'sale', ?, ?, ?, ?, ?)`,
        [
          newId(),
          input.shopId,
          line.productId,
          -line.qty,
          newStock,
          saleId,
          `Sale ${receiptNumber}`,
          input.userId ?? null,
          input.terminalId ?? null,
          ts,
        ],
      );
    }

    // Record cash movement if paid > 0
    if (paidMinor > 0) {
      const regRows = await tx.select<{ id: string; current_balance_minor: number }>(
        `SELECT id, current_balance_minor FROM cash_registers WHERE shop_id = ? AND status = 'open' ORDER BY opened_at ASC LIMIT 1`,
        [input.shopId],
      );
      if (regRows[0]) {
        const regBal = addMinor(Number(regRows[0].current_balance_minor), paidMinor);
        await tx.execute(`UPDATE cash_registers SET current_balance_minor = ? WHERE id = ?`, [regBal, regRows[0].id]);
        await tx.execute(
          `INSERT INTO cash_movements (id, register_id, shop_id, movement_type, amount_minor, reference_id, note, user_id, created_at)
           VALUES (?, ?, ?, 'sale', ?, ?, ?, ?, ?)`,
          [newId(), regRows[0].id, input.shopId, paidMinor, saleId, `Sale ${receiptNumber}`, input.userId ?? null, ts],
        );
      }
    }

    // Record Udhaar ledger entry if credit balance > 0
    if (balanceMinor > 0 && input.customerId) {
      const accRows = await tx.select<{ id: string; balance_minor: number }>(
        `SELECT id, balance_minor FROM udhaar_accounts WHERE shop_id = ? AND customer_id = ?`,
        [input.shopId, input.customerId],
      );
      let accountId: string;
      let newBalance: number;
      if (!accRows[0]) {
        accountId = newId();
        newBalance = balanceMinor;
        await tx.execute(
          `INSERT INTO udhaar_accounts (id, shop_id, customer_id, balance_minor, due_date, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
          [accountId, input.shopId, input.customerId, newBalance, input.dueDate ?? null, ts, ts],
        );
      } else {
        accountId = accRows[0].id;
        newBalance = addMinor(Number(accRows[0].balance_minor), balanceMinor);
        await tx.execute(
          `UPDATE udhaar_accounts SET balance_minor = ?, due_date = COALESCE(?, due_date), status = 'active', updated_at = ? WHERE id = ?`,
          [newBalance, input.dueDate ?? null, ts, accountId],
        );
      }

      await tx.execute(
        `INSERT INTO udhaar_transactions
         (id, account_id, shop_id, tx_type, amount_minor, balance_after_minor, reference_id, due_date, note, user_id, created_at)
         VALUES (?, ?, ?, 'credit_sale', ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          accountId,
          input.shopId,
          balanceMinor,
          newBalance,
          saleId,
          input.dueDate ?? null,
          `Credit from ${receiptNumber}`,
          input.userId ?? null,
          ts,
        ],
      );
    }

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      terminalId: input.terminalId,
      action: 'sale.completed',
      entityType: 'sale',
      entityId: saleId,
      details: { receiptNumber, totalMinor, paidMinor, balanceMinor, paymentMethod: input.paymentMethod },
    });

    await enqueueSyncOperation(tx, {
      shopId: input.shopId,
      terminalId: input.terminalId,
      entityType: 'sale',
      entityId: saleId,
      operationType: 'ledger',
      payload: { receiptNumber, totalMinor, paidMinor, balanceMinor, paymentMethod: input.paymentMethod },
    });
  });

  return { saleId, receiptNumber, totalMinor, balanceMinor };
}

export async function listSales(db: DbClient, shopId: string, limit = 100): Promise<SaleRow[]> {
  return db.select<SaleRow>(
    `SELECT s.id, s.shop_id, s.receipt_number, s.customer_id, c.name as customer_name,
            s.subtotal_minor, s.discount_minor, s.tax_minor, s.total_minor, s.paid_minor,
            s.balance_minor, s.payment_method, s.status, s.note, s.created_at
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     WHERE s.shop_id = ?
     ORDER BY s.created_at DESC
     LIMIT ?`,
    [shopId, limit],
  );
}

export async function getSaleItems(db: DbClient, saleId: string) {
  return db.select<{
    id: string;
    product_id: string;
    product_name: string;
    sku: string;
    quantity: number;
    unit_price_minor: number;
    line_total_minor: number;
  }>(`SELECT id, product_id, product_name, sku, quantity, unit_price_minor, line_total_minor FROM sale_items WHERE sale_id = ?`, [saleId]);
}

export async function refundSale(
  db: DbClient,
  shopId: string,
  saleId: string,
  userId?: string | null,
  terminalId?: string | null,
): Promise<void> {
  const ts = nowIso();
  await db.transaction(async (tx) => {
    const sales = await tx.select<SaleRow>(`SELECT * FROM sales WHERE id = ? AND shop_id = ?`, [saleId, shopId]);
    const sale = sales[0];
    if (!sale) throw new Error('Sale not found.');
    if (sale.status === 'refunded') throw new Error('This sale is already refunded.');

    const items = await tx.select<{ product_id: string; quantity: number }>(
      `SELECT product_id, quantity FROM sale_items WHERE sale_id = ?`,
      [saleId],
    );

    for (const item of items) {
      const invRows = await tx.select<{ quantity: number }>(
        `SELECT quantity FROM inventory WHERE shop_id = ? AND product_id = ?`,
        [shopId, item.product_id],
      );
      const newQty = Number(invRows[0]?.quantity ?? 0) + Number(item.quantity);
      await tx.execute(
        `UPDATE inventory SET quantity = ?, updated_at = ? WHERE shop_id = ? AND product_id = ?`,
        [newQty, ts, shopId, item.product_id],
      );
      await tx.execute(
        `INSERT INTO inventory_movements
         (id, shop_id, product_id, movement_type, quantity_delta, quantity_after, reference_type, reference_id, note, user_id, terminal_id, created_at)
         VALUES (?, ?, ?, 'refund', ?, ?, 'sale_refund', ?, ?, ?, ?, ?)`,
        [
          newId(),
          shopId,
          item.product_id,
          Number(item.quantity),
          newQty,
          saleId,
          `Refund ${sale.receipt_number}`,
          userId ?? null,
          terminalId ?? null,
          ts,
        ],
      );
    }

    await tx.execute(`UPDATE sales SET status = 'refunded', updated_at = ? WHERE id = ?`, [ts, saleId]);

    await logAudit(tx, {
      shopId,
      userId,
      terminalId,
      action: 'sale.refunded',
      entityType: 'sale',
      entityId: saleId,
      details: { receiptNumber: sale.receipt_number, totalMinor: sale.total_minor },
    });

    await enqueueSyncOperation(tx, {
      shopId,
      terminalId,
      entityType: 'sale',
      entityId: saleId,
      operationType: 'ledger',
      payload: { action: 'refund', receiptNumber: sale.receipt_number },
    });
  });
}
