import { newId, nowIso, type DbClient } from '@/db/types';
import { hashActivationKey, hashPassword, verifyPassword, generateActivationKey } from '@/lib/crypto';
import { enqueueSyncOperation, logAudit } from './auditAndSync';

export interface ShopRow {
  id: string;
  name: string;
  owner_name: string;
  business_category: string;
  phone: string | null;
  address: string | null;
  currency: string;
  timezone: string;
  tax_bps: number;
  receipt_footer: string | null;
  max_terminals: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface UserSession {
  userId: string;
  shopId: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  username: string;
  fullName: string;
  terminalId: string;
  terminalName: string;
}

export interface OnboardingInput {
  shopName: string;
  ownerName: string;
  businessCategory: string;
  phone?: string;
  address?: string;
  currency: string;
  timezone: string;
  enabledModuleIds: string[];
  adminUsername: string;
  adminFullName: string;
  adminPassword: string;
  adminEmail?: string;
  terminalName: string;
  activationKey?: string;
}

export async function getActiveShop(db: DbClient): Promise<ShopRow | null> {
  const rows = await db.select<ShopRow>('SELECT * FROM shops WHERE is_active = 1 ORDER BY created_at ASC LIMIT 1');
  return rows[0] ?? null;
}

export async function updateShopSettings(
  db: DbClient,
  shopId: string,
  patch: Partial<{
    name: string;
    owner_name: string;
    business_category: string;
    phone: string | null;
    address: string | null;
    currency: string;
    timezone: string;
    tax_bps: number;
    receipt_footer: string | null;
    max_terminals: number;
  }>,
  userId?: string | null,
): Promise<void> {
  const current = await db.select<ShopRow>('SELECT * FROM shops WHERE id = ?', [shopId]);
  if (!current[0]) throw new Error('Shop not found');
  const s = current[0];
  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE shops SET name = ?, owner_name = ?, business_category = ?, phone = ?, address = ?,
       currency = ?, timezone = ?, tax_bps = ?, receipt_footer = ?, max_terminals = ?, updated_at = ?
       WHERE id = ?`,
      [
        patch.name ?? s.name,
        patch.owner_name ?? s.owner_name,
        patch.business_category ?? s.business_category,
        patch.phone !== undefined ? patch.phone : s.phone,
        patch.address !== undefined ? patch.address : s.address,
        patch.currency ?? s.currency,
        patch.timezone ?? s.timezone,
        patch.tax_bps ?? s.tax_bps,
        patch.receipt_footer !== undefined ? patch.receipt_footer : s.receipt_footer,
        patch.max_terminals ?? s.max_terminals,
        ts,
        shopId,
      ],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: 'shop.settings_updated',
      entityType: 'shop',
      entityId: shopId,
      details: patch as Record<string, unknown>,
    });
    await enqueueSyncOperation(tx, {
      shopId,
      entityType: 'shop',
      entityId: shopId,
      operationType: 'update',
      payload: patch as Record<string, unknown>,
    });
  });
}

export async function initializeNewShop(
  db: DbClient,
  input: OnboardingInput,
): Promise<{ shop: ShopRow; session: UserSession; generatedFirstKey: string }> {
  const shopId = newId();
  const adminRoleId = newId();
  const managerRoleId = newId();
  const cashierRoleId = newId();
  const userId = newId();
  const terminalId = newId();
  const registerId = newId();
  const ts = nowIso();

  const { hash: passwordHash, salt: passwordSalt } = await hashPassword(input.adminPassword);
  const firstKey = input.activationKey?.trim() || generateActivationKey();
  const firstKeyHash = await hashActivationKey(firstKey);
  const keyHint = firstKey.slice(-4).toUpperCase();

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO shops (id, name, owner_name, business_category, phone, address, currency, timezone, tax_bps, max_terminals, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 5, 1, ?, ?)`,
      [
        shopId,
        input.shopName.trim(),
        input.ownerName.trim(),
        input.businessCategory,
        input.phone?.trim() || null,
        input.address?.trim() || null,
        input.currency || 'PKR',
        input.timezone || 'Asia/Karachi',
        ts,
        ts,
      ],
    );

    const adminPerms = ['*'];
    const managerPerms = ['dashboard', 'products', 'inventory', 'sales', 'scanner', 'qr', 'udhaar', 'suppliers', 'history', 'reports'];
    const cashierPerms = ['dashboard', 'sales', 'scanner', 'qr'];

    await tx.execute(
      `INSERT INTO user_roles (id, shop_id, name, description, permissions_json, is_system, created_at, updated_at)
       VALUES (?, ?, 'Admin', 'Full shop and terminal administration', ?, 1, ?, ?)`,
      [adminRoleId, shopId, JSON.stringify(adminPerms), ts, ts],
    );
    await tx.execute(
      `INSERT INTO user_roles (id, shop_id, name, description, permissions_json, is_system, created_at, updated_at)
       VALUES (?, ?, 'Manager', 'Operations, stock, suppliers, and reporting', ?, 1, ?, ?)`,
      [managerRoleId, shopId, JSON.stringify(managerPerms), ts, ts],
    );
    await tx.execute(
      `INSERT INTO user_roles (id, shop_id, name, description, permissions_json, is_system, created_at, updated_at)
       VALUES (?, ?, 'Cashier', 'POS sales and barcode scanning', ?, 1, ?, ?)`,
      [cashierRoleId, shopId, JSON.stringify(cashierPerms), ts, ts],
    );

    await tx.execute(
      `INSERT INTO users (id, shop_id, role_id, username, email, full_name, password_hash, password_salt, is_active, last_login_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        userId,
        shopId,
        adminRoleId,
        input.adminUsername.trim().toLowerCase(),
        input.adminEmail?.trim() || null,
        input.adminFullName.trim(),
        passwordHash,
        passwordSalt,
        ts,
        ts,
        ts,
      ],
    );

    await tx.execute(
      `INSERT INTO employees (id, shop_id, user_id, full_name, phone, role_title, salary_minor, is_active, hired_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Owner / Admin', 0, 1, ?, ?, ?)`,
      [newId(), shopId, userId, input.adminFullName.trim(), input.phone?.trim() || null, ts, ts, ts],
    );

    await tx.execute(
      `INSERT INTO terminals (id, shop_id, name, status, is_host, registered_at, last_active_at, sync_status, created_at, updated_at)
       VALUES (?, ?, ?, 'active', 1, ?, ?, 'offline', ?, ?)`,
      [terminalId, shopId, input.terminalName.trim() || 'Primary PC', ts, ts, ts, ts],
    );

    await tx.execute(
      `INSERT INTO activation_records (id, shop_id, key_hash, key_hint, label, max_terminals, status, redeemed_by_terminal_id, redeemed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'Primary Terminal Activation', 1, 'used', ?, ?, ?, ?)`,
      [newId(), shopId, firstKeyHash, keyHint, terminalId, ts, ts, ts],
    );

    await tx.execute(
      `INSERT INTO cash_registers (id, shop_id, terminal_id, name, opening_balance_minor, current_balance_minor, status, opened_at)
       VALUES (?, ?, ?, 'Main Register', 0, 0, 'open', ?)`,
      [registerId, shopId, terminalId, ts],
    );

    const uniqueMods = Array.from(new Set([...input.enabledModuleIds, 'dashboard', 'settings', 'themes']));
    for (const moduleId of uniqueMods) {
      await tx.execute(
        `INSERT INTO enabled_modules (id, shop_id, module_id, is_enabled, updated_at)
         VALUES (?, ?, ?, 1, ?)`,
        [newId(), shopId, moduleId, ts],
      );
    }

    await logAudit(tx, {
      shopId,
      userId,
      terminalId,
      action: 'shop.initialized',
      entityType: 'shop',
      entityId: shopId,
      details: { shopName: input.shopName, terminalName: input.terminalName },
    });

    await enqueueSyncOperation(tx, {
      shopId,
      terminalId,
      entityType: 'shop',
      entityId: shopId,
      operationType: 'insert',
      payload: { name: input.shopName, currency: input.currency },
    });
  });

  const shop = (await getActiveShop(db))!;
  const session: UserSession = {
    userId,
    shopId,
    roleId: adminRoleId,
    roleName: 'Admin',
    permissions: ['*'],
    username: input.adminUsername.trim().toLowerCase(),
    fullName: input.adminFullName.trim(),
    terminalId,
    terminalName: input.terminalName.trim() || 'Primary PC',
  };
  return { shop, session, generatedFirstKey: firstKey };
}

export async function authenticateUser(
  db: DbClient,
  shopId: string,
  username: string,
  password: string,
): Promise<UserSession> {
  const rows = await db.select<{
    id: string;
    shop_id: string;
    role_id: string;
    role_name: string;
    permissions_json: string;
    username: string;
    full_name: string;
    password_hash: string;
    password_salt: string;
    is_active: number;
  }>(
    `SELECT u.id, u.shop_id, u.role_id, r.name as role_name, r.permissions_json,
            u.username, u.full_name, u.password_hash, u.password_salt, u.is_active
     FROM users u
     JOIN user_roles r ON r.id = u.role_id
     WHERE u.shop_id = ? AND u.username = ?`,
    [shopId, username.trim().toLowerCase()],
  );

  const user = rows[0];
  if (!user || user.is_active !== 1) {
    throw new Error('Invalid username or inactive account.');
  }

  const ok = await verifyPassword(password, user.password_hash, user.password_salt);
  if (!ok) {
    throw new Error('Invalid username or password.');
  }

  const terminalRows = await db.select<{ id: string; name: string; status: string }>(
    `SELECT id, name, status FROM terminals WHERE shop_id = ? ORDER BY is_host DESC, created_at ASC LIMIT 1`,
    [shopId],
  );
  const terminal = terminalRows[0];
  if (terminal && terminal.status === 'revoked') {
    throw new Error('This terminal has been revoked by the shop administrator.');
  }

  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?', [ts, ts, user.id]);
    await logAudit(tx, {
      shopId,
      userId: user.id,
      terminalId: terminal?.id ?? null,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
    });
  });

  return {
    userId: user.id,
    shopId: user.shop_id,
    roleId: user.role_id,
    roleName: user.role_name,
    permissions: JSON.parse(user.permissions_json || '[]') as string[],
    username: user.username,
    fullName: user.full_name,
    terminalId: terminal?.id ?? '',
    terminalName: terminal?.name ?? 'Local PC',
  };
}

export async function listEnabledModules(db: DbClient, shopId: string): Promise<string[]> {
  const rows = await db.select<{ module_id: string }>(
    `SELECT module_id FROM enabled_modules WHERE shop_id = ? AND is_enabled = 1`,
    [shopId],
  );
  return rows.map((r) => r.module_id);
}

export async function setModuleEnabled(
  db: DbClient,
  shopId: string,
  moduleId: string,
  enabled: boolean,
  userId?: string | null,
): Promise<void> {
  const ts = nowIso();
  await db.transaction(async (tx) => {
    const existing = await tx.select<{ id: string }>(
      `SELECT id FROM enabled_modules WHERE shop_id = ? AND module_id = ?`,
      [shopId, moduleId],
    );
    if (existing[0]) {
      await tx.execute(
        `UPDATE enabled_modules SET is_enabled = ?, updated_at = ? WHERE id = ?`,
        [enabled ? 1 : 0, ts, existing[0].id],
      );
    } else {
      await tx.execute(
        `INSERT INTO enabled_modules (id, shop_id, module_id, is_enabled, updated_at) VALUES (?, ?, ?, ?, ?)`,
        [newId(), shopId, moduleId, enabled ? 1 : 0, ts],
      );
    }
    await logAudit(tx, {
      shopId,
      userId,
      action: enabled ? 'module.enabled' : 'module.disabled',
      entityType: 'module',
      entityId: moduleId,
    });
  });
}

export async function listTerminals(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    name: string;
    status: 'pending' | 'active' | 'revoked';
    is_host: number;
    registered_at: string;
    last_active_at: string | null;
    sync_status: string;
  }>(`SELECT id, name, status, is_host, registered_at, last_active_at, sync_status FROM terminals WHERE shop_id = ? ORDER BY created_at ASC`, [shopId]);
}

export async function listActivationKeys(db: DbClient, shopId: string) {
  return db.select<{
    id: string;
    key_hint: string;
    label: string | null;
    max_terminals: number;
    status: 'unused' | 'used' | 'expired' | 'revoked';
    expires_at: string | null;
    redeemed_by_terminal_id: string | null;
    redeemed_at: string | null;
    created_at: string;
  }>(`SELECT id, key_hint, label, max_terminals, status, expires_at, redeemed_by_terminal_id, redeemed_at, created_at FROM activation_records WHERE shop_id = ? ORDER BY created_at DESC`, [shopId]);
}

export async function createActivationKey(
  db: DbClient,
  shopId: string,
  input: { label?: string; expiresAt?: string | null; maxTerminals?: number },
  userId?: string | null,
): Promise<{ id: string; plaintextKeyOnce: string; keyHint: string }> {
  const plaintext = generateActivationKey();
  const keyHash = await hashActivationKey(plaintext);
  const keyHint = plaintext.slice(-4);
  const id = newId();
  const ts = nowIso();

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO activation_records (id, shop_id, key_hash, key_hint, label, max_terminals, status, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'unused', ?, ?, ?)`,
      [id, shopId, keyHash, keyHint, input.label?.trim() || null, input.maxTerminals ?? 1, input.expiresAt || null, ts, ts],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: 'license.key_created',
      entityType: 'activation_record',
      entityId: id,
      details: { keyHint, label: input.label, expiresAt: input.expiresAt },
    });
  });

  return { id, plaintextKeyOnce: plaintext, keyHint };
}

export async function redeemActivationKey(
  db: DbClient,
  shopId: string,
  rawKey: string,
  terminalName: string,
): Promise<{ terminalId: string }> {
  const keyHash = await hashActivationKey(rawKey);
  const ts = nowIso();
  const terminalId = newId();

  await db.transaction(async (tx) => {
    const records = await tx.select<{
      id: string;
      status: string;
      expires_at: string | null;
      shop_id: string;
    }>(`SELECT id, status, expires_at, shop_id FROM activation_records WHERE key_hash = ?`, [keyHash]);

    const record = records[0];
    if (!record || record.shop_id !== shopId) {
      throw new Error('Activation key not found for this shop.');
    }
    if (record.status !== 'unused') {
      throw new Error(`Activation key cannot be used (status: ${record.status}).`);
    }
    if (record.expires_at && new Date(record.expires_at).getTime() < Date.now()) {
      await tx.execute(`UPDATE activation_records SET status = 'expired', updated_at = ? WHERE id = ?`, [ts, record.id]);
      throw new Error('Activation key has expired.');
    }

    const shopRows = await tx.select<{ max_terminals: number }>(`SELECT max_terminals FROM shops WHERE id = ?`, [shopId]);
    const activeRows = await tx.select<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM terminals WHERE shop_id = ? AND status = 'active'`, [shopId]);
    if ((activeRows[0]?.cnt ?? 0) >= (shopRows[0]?.max_terminals ?? 1)) {
      throw new Error('Maximum active terminal limit reached for this shop.');
    }

    await tx.execute(
      `INSERT INTO terminals (id, shop_id, name, status, is_host, registered_at, last_active_at, sync_status, created_at, updated_at)
       VALUES (?, ?, ?, 'active', 0, ?, ?, 'offline', ?, ?)`,
      [terminalId, shopId, terminalName.trim(), ts, ts, ts, ts],
    );

    const updated = await tx.execute(
      `UPDATE activation_records
       SET status = 'used', redeemed_by_terminal_id = ?, redeemed_at = ?, updated_at = ?
       WHERE id = ? AND status = 'unused'`,
      [terminalId, ts, ts, record.id],
    );
    if (updated.rowsAffected !== 1) {
      throw new Error('Activation key was already redeemed concurrently.');
    }

    await logAudit(tx, {
      shopId,
      terminalId,
      action: 'license.terminal_activated',
      entityType: 'terminal',
      entityId: terminalId,
      details: { terminalName, activationId: record.id },
    });
  });

  return { terminalId };
}

export async function revokeTerminal(
  db: DbClient,
  shopId: string,
  terminalId: string,
  userId?: string | null,
): Promise<void> {
  const ts = nowIso();
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE terminals SET status = 'revoked', sync_status = 'offline', updated_at = ? WHERE id = ? AND shop_id = ?`,
      [ts, terminalId, shopId],
    );
    await logAudit(tx, {
      shopId,
      userId,
      action: 'license.terminal_revoked',
      entityType: 'terminal',
      entityId: terminalId,
    });
  });
}

export async function deleteUnusedActivationKey(
  db: DbClient,
  shopId: string,
  keyId: string,
  userId?: string | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.execute(
      `DELETE FROM activation_records WHERE id = ? AND shop_id = ? AND status = 'unused'`,
      [keyId, shopId],
    );
    if (res.rowsAffected === 0) {
      throw new Error('Only unused activation keys can be deleted.');
    }
    await logAudit(tx, {
      shopId,
      userId,
      action: 'license.key_deleted',
      entityType: 'activation_record',
      entityId: keyId,
    });
  });
}
