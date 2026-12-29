-- Universal Shop TUI — Central Licensing Database (Cloudflare D1 / SQLite)
-- Zero plaintext activation keys stored. Only SHA-256 hashes.

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  max_terminals INTEGER NOT NULL DEFAULT 3,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activation_keys (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  shop_name TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  key_hint TEXT NOT NULL,
  max_terminals INTEGER NOT NULL DEFAULT 3,
  enabled_modules_json TEXT NOT NULL DEFAULT '["dashboard","products","inventory","sales","udhaar","suppliers","history","settings"]',
  permissions_json TEXT NOT NULL DEFAULT '["*"]',
  status TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'used', 'expired', 'revoked')),
  expires_at TEXT,
  redeemed_by_terminal_id TEXT,
  redeemed_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (shop_id) REFERENCES shops(id)
);

CREATE TABLE IF NOT EXISTS terminals (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  shop_name TEXT NOT NULL,
  terminal_name TEXT NOT NULL,
  machine_fingerprint TEXT,
  key_hint TEXT NOT NULL,
  enabled_modules_json TEXT NOT NULL,
  permissions_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  activated_at TEXT NOT NULL,
  last_verified_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (shop_id) REFERENCES shops(id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_keys_status ON activation_keys(status);
CREATE INDEX IF NOT EXISTS idx_terminals_shop ON terminals(shop_id, status);
