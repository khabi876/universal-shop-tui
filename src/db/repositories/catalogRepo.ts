import { newId, nowIso, type DbClient } from '@/db/types';
import { enqueueSyncOperation, logAudit } from './auditAndSync';

export interface ProductWithStock {
  id: string;
  shop_id: string;
  category_id: string | null;
  category_name: string | null;
  name: string;
  description: string | null;
  sku: string;
  barcode: string | null;
  unit: string;
  purchase_price_minor: number;
  selling_price_minor: number;
  min_stock_qty: number;
  stock_qty: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

export interface CreateProductInput {
  shopId: string;
  categoryId?: string | null;
  name: string;
  description?: string | null;
  sku: string;
  barcode?: string | null;
  unit?: string;
  purchasePriceMinor: number;
  sellingPriceMinor: number;
  openingStockQty?: number;
  minStockQty?: number;
  userId?: string | null;
  terminalId?: string | null;
}

export async function listCategories(db: DbClient, shopId: string) {
  return db.select<{ id: string; name: string; description: string | null }>(
    `SELECT id, name, description FROM product_categories WHERE shop_id = ? AND is_archived = 0 ORDER BY name ASC`,
    [shopId],
  );
}

export async function createCategory(
  db: DbClient,
  shopId: string,
  name: string,
  description?: string,
): Promise<string> {
  const id = newId();
  const ts = nowIso();
  await db.execute(
    `INSERT INTO product_categories (id, shop_id, name, description, is_archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    [id, shopId, name.trim(), description?.trim() || null, ts, ts],
  );
  return id;
}

export async function listProducts(
  db: DbClient,
  shopId: string,
  options?: { search?: string; includeArchived?: boolean; lowStockOnly?: boolean },
): Promise<ProductWithStock[]> {
  const clauses: string[] = ['p.shop_id = ?'];
  const params: (string | number)[] = [shopId];

  if (!options?.includeArchived) {
    clauses.push('p.is_archived = 0');
  }
  if (options?.search?.trim()) {
    const like = `%${options.search.trim()}%`;
    clauses.push('(p.name LIKE ? OR p.sku LIKE ? OR COALESCE(p.barcode, \'\') LIKE ?)');
    params.push(like, like, like);
  }
  if (options?.lowStockOnly) {
    clauses.push('COALESCE(i.quantity, 0) <= p.min_stock_qty');
  }

  return db.select<ProductWithStock>(
    `SELECT p.id, p.shop_id, p.category_id, c.name as category_name, p.name, p.description,
            p.sku, p.barcode, p.unit, p.purchase_price_minor, p.selling_price_minor,
            p.min_stock_qty, COALESCE(i.quantity, 0) as stock_qty, p.is_archived,
            p.created_at, p.updated_at
     FROM products p
     LEFT JOIN product_categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.shop_id = p.shop_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY p.name ASC`,
    params,
  );
}

export async function findProductByCode(
  db: DbClient,
  shopId: string,
  code: string,
): Promise<ProductWithStock | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;
  const rows = await db.select<ProductWithStock>(
    `SELECT p.id, p.shop_id, p.category_id, c.name as category_name, p.name, p.description,
            p.sku, p.barcode, p.unit, p.purchase_price_minor, p.selling_price_minor,
            p.min_stock_qty, COALESCE(i.quantity, 0) as stock_qty, p.is_archived,
            p.created_at, p.updated_at
     FROM products p
     LEFT JOIN product_categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.shop_id = p.shop_id
     WHERE p.shop_id = ? AND p.is_archived = 0 AND (p.barcode = ? OR p.sku = ? OR p.id = ?)
     LIMIT 1`,
    [shopId, trimmed, trimmed, trimmed],
  );
  return rows[0] ?? null;
}

export async function createProduct(db: DbClient, input: CreateProductInput): Promise<string> {
  const productId = newId();
  const invId = newId();
  const ts = nowIso();
  const openingQty = Math.trunc(input.openingStockQty ?? 0);

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO products
       (id, shop_id, category_id, name, description, sku, barcode, unit, purchase_price_minor, selling_price_minor, min_stock_qty, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        productId,
        input.shopId,
        input.categoryId || null,
        input.name.trim(),
        input.description?.trim() || null,
        input.sku.trim().toUpperCase(),
        input.barcode?.trim() || null,
        input.unit?.trim() || 'pcs',
        input.purchasePriceMinor,
        input.sellingPriceMinor,
        Math.trunc(input.minStockQty ?? 0),
        ts,
        ts,
      ],
    );

    await tx.execute(
      `INSERT INTO inventory (id, shop_id, product_id, quantity, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [invId, input.shopId, productId, openingQty, ts],
    );

    if (openingQty !== 0) {
      await tx.execute(
        `INSERT INTO inventory_movements
         (id, shop_id, product_id, movement_type, quantity_delta, quantity_after, note, user_id, terminal_id, created_at)
         VALUES (?, ?, ?, 'opening', ?, ?, 'Opening stock', ?, ?, ?)`,
        [newId(), input.shopId, productId, openingQty, openingQty, input.userId ?? null, input.terminalId ?? null, ts],
      );
    }

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      terminalId: input.terminalId,
      action: 'product.created',
      entityType: 'product',
      entityId: productId,
      details: { name: input.name, sku: input.sku, openingQty },
    });

    await enqueueSyncOperation(tx, {
      shopId: input.shopId,
      terminalId: input.terminalId,
      entityType: 'product',
      entityId: productId,
      operationType: 'insert',
      payload: { name: input.name, sku: input.sku, sellingPriceMinor: input.sellingPriceMinor },
    });
  });

  return productId;
}

export async function updateProduct(
  db: DbClient,
  shopId: string,
  productId: string,
  patch: Partial<{
    categoryId: string | null;
    name: string;
    description: string | null;
    sku: string;
    barcode: string | null;
    unit: string;
    purchasePriceMinor: number;
    sellingPriceMinor: number;
    minStockQty: number;
  }>,
  userId?: string | null,
): Promise<void> {
  const rows = await db.select<ProductWithStock>(`SELECT * FROM products WHERE id = ? AND shop_id = ?`, [
    productId,
    shopId,
  ]);
  const p = rows[0];
  if (!p) throw new Error('Product not found');
  const ts = nowIso();

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE products
       SET category_id = ?, name = ?, description = ?, sku = ?, barcode = ?, unit = ?,
           purchase_price_minor = ?, selling_price_minor = ?, min_stock_qty = ?, updated_at = ?
       WHERE id = ? AND shop_id = ?`,
      [
        patch.categoryId !== undefined ? patch.categoryId : p.category_id,
        patch.name !== undefined ? patch.name.trim() : p.name,
        patch.description !== undefined ? patch.description : p.description,
        patch.sku !== undefined ? patch.sku.trim().toUpperCase() : p.sku,
        patch.barcode !== undefined ? patch.barcode : p.barcode,
        patch.unit !== undefined ? patch.unit : p.unit,
        patch.purchasePriceMinor !== undefined ? patch.purchasePriceMinor : p.purchase_price_minor,
        patch.sellingPriceMinor !== undefined ? patch.sellingPriceMinor : p.selling_price_minor,
        patch.minStockQty !== undefined ? Math.trunc(patch.minStockQty) : p.min_stock_qty,
        ts,
        productId,
        shopId,
      ],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: 'product.updated',
      entityType: 'product',
      entityId: productId,
      details: patch as Record<string, unknown>,
    });
    await enqueueSyncOperation(tx, {
      shopId,
      entityType: 'product',
      entityId: productId,
      operationType: 'update',
      payload: patch as Record<string, unknown>,
    });
  });
}

export async function archiveProduct(
  db: DbClient,
  shopId: string,
  productId: string,
  archived = true,
  userId?: string | null,
): Promise<void> {
  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE products SET is_archived = ?, deleted_at = ?, updated_at = ? WHERE id = ? AND shop_id = ?`,
      [archived ? 1 : 0, archived ? ts : null, ts, productId, shopId],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: archived ? 'product.archived' : 'product.restored',
      entityType: 'product',
      entityId: productId,
    });
    await enqueueSyncOperation(tx, {
      shopId,
      entityType: 'product',
      entityId: productId,
      operationType: 'archive',
      payload: { is_archived: archived },
    });
  });
}

export async function adjustInventory(
  db: DbClient,
  input: {
    shopId: string;
    productId: string;
    quantityDelta: number;
    movementType: 'adjustment' | 'transfer' | 'reconciliation' | 'purchase' | 'refund';
    note?: string;
    userId?: string | null;
    terminalId?: string | null;
  },
): Promise<number> {
  const delta = Math.trunc(input.quantityDelta);
  if (delta === 0) throw new Error('Stock adjustment quantity cannot be zero.');
  const ts = nowIso();

  let newQty = 0;
  await db.transaction(async (tx) => {
    const rows = await tx.select<{ id: string; quantity: number }>(
      `SELECT id, quantity FROM inventory WHERE shop_id = ? AND product_id = ?`,
      [input.shopId, input.productId],
    );
    if (!rows[0]) {
      newQty = delta;
      await tx.execute(
        `INSERT INTO inventory (id, shop_id, product_id, quantity, updated_at) VALUES (?, ?, ?, ?, ?)`,
        [newId(), input.shopId, input.productId, newQty, ts],
      );
    } else {
      newQty = Number(rows[0].quantity) + delta;
      if (newQty < 0) {
        throw new Error(`Insufficient stock. Available: ${rows[0].quantity}, requested change: ${delta}`);
      }
      await tx.execute(
        `UPDATE inventory SET quantity = ?, updated_at = ? WHERE id = ?`,
        [newQty, ts, rows[0].id],
      );
    }

    await tx.execute(
      `INSERT INTO inventory_movements
       (id, shop_id, product_id, movement_type, quantity_delta, quantity_after, note, user_id, terminal_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        input.shopId,
        input.productId,
        input.movementType,
        delta,
        newQty,
        input.note?.trim() || null,
        input.userId ?? null,
        input.terminalId ?? null,
        ts,
      ],
    );

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      terminalId: input.terminalId,
      action: `inventory.${input.movementType}`,
      entityType: 'product',
      entityId: input.productId,
      details: { delta, quantityAfter: newQty, note: input.note },
    });

    await enqueueSyncOperation(tx, {
      shopId: input.shopId,
      terminalId: input.terminalId,
      entityType: 'inventory_movement',
      entityId: input.productId,
      operationType: 'ledger',
      payload: { delta, quantityAfter: newQty, movementType: input.movementType },
    });
  });

  return newQty;
}

export async function listInventoryMovements(db: DbClient, shopId: string, limit = 100) {
  return db.select<{
    id: string;
    product_id: string;
    product_name: string;
    sku: string;
    movement_type: string;
    quantity_delta: number;
    quantity_after: number;
    note: string | null;
    created_at: string;
  }>(
    `SELECT m.id, m.product_id, p.name as product_name, p.sku, m.movement_type,
            m.quantity_delta, m.quantity_after, m.note, m.created_at
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     WHERE m.shop_id = ?
     ORDER BY m.created_at DESC
     LIMIT ?`,
    [shopId, limit],
  );
}
