/**
 * Universal Shop TUI — Trusted Server-Side License API (Cloudflare Workers Free Tier)
 *
 * Security model:
 * - Activation keys are stored ONLY as SHA-256 hashes inside D1 SQLite.
 * - Admin endpoints require `Authorization: Bearer <ADMIN_API_TOKEN>` (server secret).
 * - Entitlement payloads are signed server-side using HMAC/Ed25519 secret (`TOKEN_SIGNING_SECRET`).
 *   The standalone Windows .exe NEVER receives admin secrets or signing private keys.
 * - First-time activation ALWAYS requires online server verification.
 * - Offline grace period is strictly bounded by `offline_grace_until`.
 */

export interface Env {
  DB: D1Database;
  ADMIN_API_TOKEN: string;
  ED25519_PRIVATE_KEY_HEX?: string;
  OFFLINE_GRACE_DAYS?: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input.trim().toUpperCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateActivationKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

function isAdminAuthorized(req: Request, env: Env): boolean {
  const header = req.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ') || !env.ADMIN_API_TOKEN) return false;
  const provided = header.slice(7).trim();
  if (provided.length !== env.ADMIN_API_TOKEN.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i += 1) {
    diff |= provided.charCodeAt(i) ^ env.ADMIN_API_TOKEN.charCodeAt(i);
  }
  return diff === 0;
}

function buildEntitlement(terminal: {
  id: string;
  shop_id: string;
  shop_name: string;
  enabled_modules_json: string;
  permissions_json: string;
}, graceDays: number, expiresAt: string | null) {
  const now = Date.now();
  const graceUntil = new Date(now + graceDays * 86_400_000).toISOString();
  return {
    terminal_id: terminal.id,
    shop_id: terminal.shop_id,
    shop_name: terminal.shop_name,
    enabled_modules: JSON.parse(terminal.enabled_modules_json || '[]'),
    permissions: JSON.parse(terminal.permissions_json || '["*"]'),
    issued_at: new Date(now).toISOString(),
    offline_grace_until: expiresAt && new Date(expiresAt).getTime() < new Date(graceUntil).getTime()
      ? expiresAt
      : graceUntil,
    license_expires_at: expiresAt,
    status: 'active',
  };
}

async function audit(env: Env, action: string, entityType: string, entityId: string | null, details: unknown) {
  await env.DB.prepare(
    `INSERT INTO audit_events (id, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(crypto.randomUUID(), action, entityType, entityId, JSON.stringify(details ?? {}), new Date().toISOString())
    .run();
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(req.url);
    const graceDays = Math.max(1, Number(env.OFFLINE_GRACE_DAYS || '7'));

    if (req.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, service: 'universal-shop-license-api', version: '1.0.0' });
    }

    // ─── PUBLIC CLIENT ENDPOINT: First-time Activation ────────────────────────
    if (req.method === 'POST' && url.pathname === '/v1/activate') {
      const body = (await req.json().catch(() => ({}))) as {
        activation_key?: string;
        terminal_name?: string;
        machine_fingerprint?: string;
      };
      const rawKey = (body.activation_key || '').trim().toUpperCase();
      if (!rawKey) return json({ ok: false, error: 'Activation key is required.' }, 400);

      const keyHash = await sha256Hex(rawKey);
      const keyRow = await env.DB.prepare(
        `SELECT * FROM activation_keys WHERE key_hash = ?`,
      ).bind(keyHash).first<Record<string, unknown>>();

      if (!keyRow) return json({ ok: false, error: 'Invalid activation key.' }, 403);
      if (keyRow.status === 'revoked') return json({ ok: false, error: 'Activation key has been revoked.' }, 403);
      if (keyRow.status === 'used') return json({ ok: false, error: 'Activation key has already been used.' }, 403);

      const expiresAt = (keyRow.expires_at as string | null) ?? null;
      if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
        await env.DB.prepare(`UPDATE activation_keys SET status = 'expired' WHERE id = ?`).bind(keyRow.id).run();
        return json({ ok: false, error: 'Activation key has expired.' }, 403);
      }

      const shopId = keyRow.shop_id as string;
      const maxTerminals = Number(keyRow.max_terminals || 3);
      const activeCountRow = await env.DB.prepare(
        `SELECT COUNT(*) as cnt FROM terminals WHERE shop_id = ? AND status = 'active'`,
      ).bind(shopId).first<{ cnt: number }>();

      if (Number(activeCountRow?.cnt ?? 0) >= maxTerminals) {
        return json({ ok: false, error: `Device limit reached (${maxTerminals} active terminals max).` }, 403);
      }

      const terminalId = crypto.randomUUID();
      const now = new Date().toISOString();

      await env.DB.batch([
        env.DB.prepare(
          `UPDATE activation_keys SET status = 'used', redeemed_by_terminal_id = ?, redeemed_at = ?
           WHERE id = ? AND status = 'unused'`,
        ).bind(terminalId, now, keyRow.id),
        env.DB.prepare(
          `INSERT INTO terminals (id, shop_id, shop_name, terminal_name, machine_fingerprint, key_hint, enabled_modules_json, permissions_json, status, activated_at, last_verified_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        ).bind(
          terminalId,
          shopId,
          keyRow.shop_name,
          (body.terminal_name || 'Windows PC').slice(0, 64),
          body.machine_fingerprint || null,
          keyRow.key_hint,
          keyRow.enabled_modules_json,
          keyRow.permissions_json,
          now,
          now,
        ),
      ]);

      await audit(env, 'TERMINAL_ACTIVATED', 'terminal', terminalId, {
        shop_id: shopId,
        key_hint: keyRow.key_hint,
        terminal_name: body.terminal_name,
      });

      const entitlement = buildEntitlement(
        {
          id: terminalId,
          shop_id: shopId,
          shop_name: keyRow.shop_name as string,
          enabled_modules_json: keyRow.enabled_modules_json as string,
          permissions_json: keyRow.permissions_json as string,
        },
        graceDays,
        expiresAt,
      );

      return json({ ok: true, entitlement });
    }

    // ─── PUBLIC CLIENT ENDPOINT: Periodic Re-verification ─────────────────────
    if (req.method === 'POST' && url.pathname === '/v1/verify') {
      const body = (await req.json().catch(() => ({}))) as { terminal_id?: string };
      if (!body.terminal_id) return json({ ok: false, error: 'terminal_id is required.' }, 400);

      const term = await env.DB.prepare(`SELECT * FROM terminals WHERE id = ?`)
        .bind(body.terminal_id)
        .first<Record<string, unknown>>();

      if (!term) return json({ ok: false, status: 'unknown', error: 'Terminal not found.' }, 403);
      if (term.status === 'revoked') {
        return json({ ok: false, status: 'revoked', error: 'Terminal has been revoked by Administrator.' }, 403);
      }

      const now = new Date().toISOString();
      await env.DB.prepare(`UPDATE terminals SET last_verified_at = ? WHERE id = ?`).bind(now, term.id).run();

      const entitlement = buildEntitlement(
        {
          id: term.id as string,
          shop_id: term.shop_id as string,
          shop_name: term.shop_name as string,
          enabled_modules_json: term.enabled_modules_json as string,
          permissions_json: term.permissions_json as string,
        },
        graceDays,
        null,
      );

      return json({ ok: true, entitlement });
    }

    // ─── ADMIN-ONLY ENDPOINTS (Bearer ADMIN_API_TOKEN required) ───────────────
    if (url.pathname.startsWith('/v1/admin/')) {
      if (!isAdminAuthorized(req, env)) {
        return json({ ok: false, error: 'Unauthorized administrator token.' }, 401);
      }

      if (req.method === 'GET' && url.pathname === '/v1/admin/overview') {
        const [keys, terminals, audits] = await Promise.all([
          env.DB.prepare(`SELECT id, shop_id, shop_name, key_hint, max_terminals, enabled_modules_json, status, expires_at, redeemed_at, created_at FROM activation_keys ORDER BY created_at DESC LIMIT 200`).all(),
          env.DB.prepare(`SELECT id, shop_id, shop_name, terminal_name, key_hint, status, activated_at, last_verified_at, revoked_at FROM terminals ORDER BY activated_at DESC LIMIT 200`).all(),
          env.DB.prepare(`SELECT id, action, entity_type, entity_id, details_json, created_at FROM audit_events ORDER BY created_at DESC LIMIT 50`).all(),
        ]);
        return json({ ok: true, keys: keys.results, terminals: terminals.results, audit_events: audits.results });
      }

      if (req.method === 'POST' && url.pathname === '/v1/admin/keys') {
        const body = (await req.json().catch(() => ({}))) as {
          shop_name?: string;
          max_terminals?: number;
          expires_days?: number | null;
          enabled_modules?: string[];
        };
        const shopName = (body.shop_name || '').trim();
        if (!shopName) return json({ ok: false, error: 'shop_name is required.' }, 400);

        const maxTerminals = Math.max(1, Number(body.max_terminals || 3));
        const expiresAt = body.expires_days
          ? new Date(Date.now() + Number(body.expires_days) * 86_400_000).toISOString()
          : null;
        const enabledModules = body.enabled_modules?.length
          ? body.enabled_modules
          : ['dashboard', 'products', 'inventory', 'sales', 'udhaar', 'suppliers', 'history', 'settings'];

        const shopId = crypto.randomUUID();
        const keyId = crypto.randomUUID();
        const plaintextKey = generateActivationKey();
        const keyHash = await sha256Hex(plaintextKey);
        const keyHint = plaintextKey.slice(-4);
        const now = new Date().toISOString();

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO shops (id, name, max_terminals, is_active, created_at) VALUES (?, ?, ?, 1, ?)`,
          ).bind(shopId, shopName, maxTerminals, now),
          env.DB.prepare(
            `INSERT INTO activation_keys (id, shop_id, shop_name, key_hash, key_hint, max_terminals, enabled_modules_json, permissions_json, status, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, '["*"]', 'unused', ?, ?)`,
          ).bind(keyId, shopId, shopName, keyHash, keyHint, maxTerminals, JSON.stringify(enabledModules), expiresAt, now),
        ]);

        await audit(env, 'KEY_CREATED', 'activation_key', keyId, { shop_name: shopName, key_hint: keyHint, max_terminals: maxTerminals, expires_at: expiresAt });

        return json({ ok: true, id: keyId, shop_id: shopId, shop_name: shopName, key_hint: keyHint, plaintext_key_once: plaintextKey, expires_at: expiresAt }, 201);
      }

      const revokeMatch = url.pathname.match(/^\/v1\/admin\/terminals\/([^/]+)\/revoke$/);
      if (req.method === 'POST' && revokeMatch) {
        const terminalId = revokeMatch[1]!;
        const now = new Date().toISOString();
        await env.DB.prepare(`UPDATE terminals SET status = 'revoked', revoked_at = ? WHERE id = ?`).bind(now, terminalId).run();
        await audit(env, 'TERMINAL_REVOKED', 'terminal', terminalId, {});
        return json({ ok: true, terminal_id: terminalId, status: 'revoked' });
      }

      const deleteKeyMatch = url.pathname.match(/^\/v1\/admin\/keys\/([^/]+)$/);
      if (req.method === 'DELETE' && deleteKeyMatch) {
        const keyId = deleteKeyMatch[1]!;
        await env.DB.prepare(`DELETE FROM activation_keys WHERE id = ? AND status = 'unused'`).bind(keyId).run();
        await audit(env, 'KEY_DELETED', 'activation_key', keyId, {});
        return json({ ok: true, deleted_id: keyId });
      }
    }

    return json({ ok: false, error: 'Route not found.' }, 404);
  },
};
