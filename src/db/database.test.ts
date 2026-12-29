import { describe, expect, it, beforeEach } from 'vitest';
import { createInMemoryTestDb, splitSqlStatements } from '@/db/client';
import { MIGRATION_001_INITIAL } from '@/db/migrations/001_initial';
import { checkIntegrity } from '@/db/migrate';
import type { DbClient } from '@/db/types';
import {
  authenticateUser,
  createActivationKey,
  initializeNewShop,
  listTerminals,
  redeemActivationKey,
  revokeTerminal,
} from '@/db/repositories/shopRepo';
import {
  adjustInventory,
  createProduct,
  findProductByCode,
  listInventoryMovements,
  listProducts,
} from '@/db/repositories/catalogRepo';
import { createSale, refundSale } from '@/db/repositories/salesRepo';
import {
  createCustomer,
  createPurchase,
  createSupplier,
  listCustomers,
  paySupplierBalance,
  recordUdhaarPayment,
} from '@/db/repositories/accountsRepo';
import { getDashboardMetrics, recordExpense } from '@/db/repositories/staffAndReportsRepo';
import { getSyncStats } from '@/db/repositories/auditAndSync';

describe('Universal Shop TUI — Full SQLite Integration Suite', () => {
  let db: DbClient;

  beforeEach(async () => {
    db = await createInMemoryTestDb();
  });

  it('splitSqlStatements preserves every CREATE TABLE after leading -- comments', () => {
    const stmts = splitSqlStatements(MIGRATION_001_INITIAL.sql);
    const createTables = stmts.filter((s) => /^CREATE TABLE/i.test(s));
    expect(createTables.length).toBeGreaterThanOrEqual(31);
  });

  it('passes SQLite PRAGMA integrity_check and creates all 31 tables', async () => {
    const integrity = await checkIntegrity(db);
    expect(integrity.ok).toBe(true);
    const tables = await db.select<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
    );
    expect(tables.length).toBeGreaterThanOrEqual(31);
  });

  it('onboards a shop, hashes admin password with PBKDF2, and authenticates', async () => {
    const { shop } = await initializeNewShop(db, {
      shopName: 'Test Mart',
      ownerName: 'Ali',
      businessCategory: 'grocery',
      currency: 'PKR',
      timezone: 'Asia/Karachi',
      enabledModuleIds: ['products', 'sales', 'inventory'],
      adminUsername: 'admin',
      adminFullName: 'Ali Khan',
      adminPassword: 'secretPassword1',
      terminalName: 'Counter 1',
    });

    const session = await authenticateUser(db, shop.id, 'admin', 'secretPassword1');
    expect(session.roleName).toBe('Admin');
    await expect(authenticateUser(db, shop.id, 'admin', 'wrongpass')).rejects.toThrow();
  });

  it('handles product CRUD, stock movements, atomic POS sales, idempotency, Udhaar, refunds, and dashboard P&L', async () => {
    const { shop, session } = await initializeNewShop(db, {
      shopName: 'Corner Store',
      ownerName: 'Sara',
      businessCategory: 'general_store',
      currency: 'PKR',
      timezone: 'Asia/Karachi',
      enabledModuleIds: ['products', 'sales', 'inventory', 'udhaar', 'suppliers'],
      adminUsername: 'sara',
      adminFullName: 'Sara',
      adminPassword: 'password123',
      terminalName: 'Main PC',
    });

    const productId = await createProduct(db, {
      shopId: shop.id,
      name: 'Tea Pack',
      sku: 'TEA-001',
      barcode: '8961001',
      purchasePriceMinor: 50000, // 500.00 PKR
      sellingPriceMinor: 75000, // 750.00 PKR
      openingStockQty: 10,
      minStockQty: 3,
      userId: session.userId,
    });

    const found = await findProductByCode(db, shop.id, '8961001');
    expect(found?.name).toBe('Tea Pack');

    // Stock adjustment
    const afterAdj = await adjustInventory(db, {
      shopId: shop.id,
      productId,
      quantityDelta: -2,
      movementType: 'adjustment',
      note: 'Damaged packs',
    });
    expect(afterAdj).toBe(8);

    // Prevent negative stock
    await expect(
      adjustInventory(db, {
        shopId: shop.id,
        productId,
        quantityDelta: -50,
        movementType: 'adjustment',
      }),
    ).rejects.toThrow(/Insufficient stock/);

    const customerId = await createCustomer(db, shop.id, { name: 'Ahmed' });

    // Credit sale with idempotency key
    const sale1 = await createSale(db, {
      shopId: shop.id,
      items: [{ productId, quantity: 2 }], // 1500.00 PKR, COGS 1000.00 PKR
      customerId,
      paidMinor: 50000, // 500.00 paid, 1000.00 Udhaar balance
      paymentMethod: 'udhaar',
      idempotencyKey: 'SALE-IDEMP-001',
    });
    expect(sale1.totalMinor).toBe(150000);
    expect(sale1.balanceMinor).toBe(100000);

    // Duplicate retry returns same sale without double-decrementing stock
    const saleDup = await createSale(db, {
      shopId: shop.id,
      items: [{ productId, quantity: 2 }],
      customerId,
      paidMinor: 50000,
      paymentMethod: 'udhaar',
      idempotencyKey: 'SALE-IDEMP-001',
    });
    expect(saleDup.saleId).toBe(sale1.saleId);

    const prodsAfterSale = await listProducts(db, shop.id);
    expect(prodsAfterSale[0]?.stock_qty).toBe(6);

    // Receive Udhaar payment
    const newBal = await recordUdhaarPayment(db, {
      shopId: shop.id,
      customerId,
      amountMinor: 40000,
      paymentMethod: 'cash',
    });
    expect(newBal).toBe(60000);

    const customers = await listCustomers(db, shop.id);
    expect(customers[0]?.udhaar_balance_minor).toBe(60000);

    // Record expense and verify P&L metrics
    await recordExpense(db, {
      shopId: shop.id,
      category: 'Electricity',
      description: 'Monthly bill',
      amountMinor: 20000, // 200.00
      expenseDate: new Date().toISOString().slice(0, 10),
    });

    const metrics = await getDashboardMetrics(db, shop.id);
    expect(metrics.revenueMinor).toBe(150000);
    expect(metrics.grossProfitMinor).toBe(50000); // 1500 - 1000 COGS
    expect(metrics.netProfitMinor).toBe(30000); // 500 - 200 expense
    expect(metrics.udhaarOutstandingMinor).toBe(60000);

    // Refund restores stock
    await refundSale(db, shop.id, sale1.saleId);
    const prodsAfterRefund = await listProducts(db, shop.id);
    expect(prodsAfterRefund[0]?.stock_qty).toBe(8);

    // Movements & sync outbox were recorded
    const moves = await listInventoryMovements(db, shop.id);
    expect(moves.length).toBeGreaterThanOrEqual(4);
    const syncStats = await getSyncStats(db, shop.id);
    expect(syncStats.pending).toBeGreaterThanOrEqual(5);

    // Supplier purchase increments stock & payment settles balance
    const supId = await createSupplier(db, shop.id, { name: 'National Distributors' });
    await createPurchase(db, {
      shopId: shop.id,
      supplierId: supId,
      productId,
      quantity: 5,
      unitCostMinor: 48000,
      paidMinor: 100000,
    });
    await paySupplierBalance(db, { shopId: shop.id, supplierId: supId, amountMinor: 140000 });
    const prodsAfterPo = await listProducts(db, shop.id);
    expect(prodsAfterPo[0]?.stock_qty).toBe(13);
  });

  it('enforces single-use activation keys and terminal revocation', async () => {
    const { shop } = await initializeNewShop(db, {
      shopName: 'Multi PC Shop',
      ownerName: 'Omar',
      businessCategory: 'electronics',
      currency: 'PKR',
      timezone: 'Asia/Karachi',
      enabledModuleIds: ['products', 'sales'],
      adminUsername: 'omar',
      adminFullName: 'Omar',
      adminPassword: 'password123',
      terminalName: 'Host PC',
    });

    const key = await createActivationKey(db, shop.id, { label: 'PC 2' });
    const { terminalId } = await redeemActivationKey(db, shop.id, key.plaintextKeyOnce, 'PC 2');

    // Reusing the same key must fail
    await expect(redeemActivationKey(db, shop.id, key.plaintextKeyOnce, 'PC 3')).rejects.toThrow();

    // Revoking terminal updates status
    await revokeTerminal(db, shop.id, terminalId);
    const terms = await listTerminals(db, shop.id);
    const revoked = terms.find((t) => t.id === terminalId);
    expect(revoked?.status).toBe('revoked');
  });
});
