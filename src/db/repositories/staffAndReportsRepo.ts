import { newId, nowIso, type DbClient } from '@/db/types';
import { hashPassword } from '@/lib/crypto';
import { logAudit } from './auditAndSync';

export async function listRoles(db: DbClient, shopId: string) {
  return db.select<{ id: string; name: string; description: string | null }>(
    `SELECT id, name, description FROM user_roles WHERE shop_id = ? ORDER BY name ASC`,
    [shopId],
  );
}

export async function listEmployees(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    user_id: string | null;
    full_name: string;
    phone: string | null;
    role_title: string;
    salary_minor: number;
    is_active: number;
    username: string | null;
    last_login_at: string | null;
  }>(
    `SELECT e.id, e.user_id, e.full_name, e.phone, e.role_title, e.salary_minor, e.is_active,
            u.username, u.last_login_at
     FROM employees e
     LEFT JOIN users u ON u.id = e.user_id
     WHERE e.shop_id = ?
     ORDER BY e.full_name ASC`,
    [shopId],
  );
}

export async function createEmployeeWithLogin(
  db: DbClient,
  input: {
    shopId: string;
    fullName: string;
    phone?: string;
    roleId: string;
    roleTitle: string;
    salaryMinor?: number;
    username?: string;
    password?: string;
    actorUserId?: string | null;
  },
): Promise<string> {
  const empId = newId();
  const ts = nowIso();
  let userId: string | null = null;

  await db.transaction(async (tx) => {
    if (input.username?.trim() && input.password) {
      const { hash, salt } = await hashPassword(input.password);
      userId = newId();
      await tx.execute(
        `INSERT INTO users (id, shop_id, role_id, username, full_name, password_hash, password_salt, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [userId, input.shopId, input.roleId, input.username.trim().toLowerCase(), input.fullName.trim(), hash, salt, ts, ts],
      );
    }

    await tx.execute(
      `INSERT INTO employees (id, shop_id, user_id, full_name, phone, role_title, salary_minor, is_active, hired_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [empId, input.shopId, userId, input.fullName.trim(), input.phone?.trim() || null, input.roleTitle.trim(), Math.max(0, Math.trunc(input.salaryMinor ?? 0)), ts, ts, ts],
    );

    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.actorUserId,
      action: 'staff.created',
      entityType: 'employee',
      entityId: empId,
      details: { fullName: input.fullName, roleTitle: input.roleTitle, hasLogin: !!userId },
    });
  });

  return empId;
}

export async function toggleEmployeeActive(
  db: DbClient,
  shopId: string,
  employeeId: string,
  active: boolean,
  actorUserId?: string | null,
): Promise<void> {
  const ts = nowIso();
  await db.transaction(async (tx) => {
    const rows = await tx.select<{ user_id: string | null }>(`SELECT user_id FROM employees WHERE id = ? AND shop_id = ?`, [employeeId, shopId]);
    await tx.execute(`UPDATE employees SET is_active = ?, updated_at = ? WHERE id = ? AND shop_id = ?`, [active ? 1 : 0, ts, employeeId, shopId]);
    if (rows[0]?.user_id) {
      await tx.execute(`UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?`, [active ? 1 : 0, ts, rows[0].user_id]);
    }
    await logAudit(tx, {
      shopId,
      userId: actorUserId,
      action: active ? 'staff.activated' : 'staff.deactivated',
      entityType: 'employee',
      entityId: employeeId,
    });
  });
}

export async function recordExpense(
  db: DbClient,
  input: {
    shopId: string;
    category: string;
    description: string;
    amountMinor: number;
    expenseDate: string;
    userId?: string | null;
  },
): Promise<string> {
  const id = newId();
  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO expenses (id, shop_id, category, description, amount_minor, expense_date, payment_method, user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'cash', ?, ?, ?)`,
      [id, input.shopId, input.category.trim(), input.description.trim(), Math.max(0, Math.trunc(input.amountMinor)), input.expenseDate, input.userId ?? null, ts, ts],
    );
    await logAudit(tx, {
      shopId: input.shopId,
      userId: input.userId,
      action: 'expense.recorded',
      entityType: 'expense',
      entityId: id,
      details: { category: input.category, amountMinor: input.amountMinor },
    });
  });
  return id;
}

export async function listExpenses(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    category: string;
    description: string;
    amount_minor: number;
    expense_date: string;
    created_at: string;
  }>(`SELECT id, category, description, amount_minor, expense_date, created_at FROM expenses WHERE shop_id = ? ORDER BY expense_date DESC, created_at DESC LIMIT 100`, [shopId]);
}

export async function getDashboardMetrics(db: DbClient, shopId: string) {
  const todayPrefix = new Date().toISOString().slice(0, 10);

  const [salesTotal, todaySales, productCount, lowStockCount, expenseTotal, udhaarTotal, cogsRows, valuationRows] =
    await Promise.all([
      db.select<{ total: number; cnt: number }>(`SELECT COALESCE(SUM(total_minor), 0) as total, COUNT(*) as cnt FROM sales WHERE shop_id = ? AND status = 'completed'`, [shopId]),
      db.select<{ total: number; cnt: number }>(`SELECT COALESCE(SUM(total_minor), 0) as total, COUNT(*) as cnt FROM sales WHERE shop_id = ? AND status = 'completed' AND created_at LIKE ?`, [shopId, `${todayPrefix}%`]),
      db.select<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM products WHERE shop_id = ? AND is_archived = 0`, [shopId]),
      db.select<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM products p LEFT JOIN inventory i ON i.product_id = p.id WHERE p.shop_id = ? AND p.is_archived = 0 AND COALESCE(i.quantity, 0) <= p.min_stock_qty`, [shopId]),
      db.select<{ total: number }>(`SELECT COALESCE(SUM(amount_minor), 0) as total FROM expenses WHERE shop_id = ?`, [shopId]),
      db.select<{ total: number }>(`SELECT COALESCE(SUM(balance_minor), 0) as total FROM udhaar_accounts WHERE shop_id = ?`, [shopId]),
      db.select<{ total: number }>(
        `SELECT COALESCE(SUM(si.cost_price_minor * si.quantity), 0) as total
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
         WHERE s.shop_id = ? AND s.status = 'completed'`,
        [shopId],
      ),
      db.select<{ cost_val: number; retail_val: number }>(
        `SELECT COALESCE(SUM(p.purchase_price_minor * COALESCE(i.quantity, 0)), 0) as cost_val,
                COALESCE(SUM(p.selling_price_minor * COALESCE(i.quantity, 0)), 0) as retail_val
         FROM products p LEFT JOIN inventory i ON i.product_id = p.id
         WHERE p.shop_id = ? AND p.is_archived = 0`,
        [shopId],
      ),
    ]);

  const revenueMinor = Number(salesTotal[0]?.total ?? 0);
  const cogsMinor = Number(cogsRows[0]?.total ?? 0);
  const expensesMinor = Number(expenseTotal[0]?.total ?? 0);
  const grossProfitMinor = revenueMinor - cogsMinor;
  const netProfitMinor = grossProfitMinor - expensesMinor;

  return {
    revenueMinor,
    salesCount: Number(salesTotal[0]?.cnt ?? 0),
    todaySalesMinor: Number(todaySales[0]?.total ?? 0),
    todaySalesCount: Number(todaySales[0]?.cnt ?? 0),
    totalProducts: Number(productCount[0]?.cnt ?? 0),
    lowStockCount: Number(lowStockCount[0]?.cnt ?? 0),
    expensesMinor,
    udhaarOutstandingMinor: Number(udhaarTotal[0]?.total ?? 0),
    grossProfitMinor,
    netProfitMinor,
    inventoryCostValueMinor: Number(valuationRows[0]?.cost_val ?? 0),
    inventoryRetailValueMinor: Number(valuationRows[0]?.retail_val ?? 0),
  };
}
