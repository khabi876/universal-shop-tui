use crate::license::LicenseEntitlement;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub fn data_dir() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("UniversalShopTUI").join("data")
}

pub fn backup_dir() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("UniversalShopTUI").join("backups")
}

pub fn db_path() -> PathBuf {
    data_dir().join("shop.db")
}

pub struct ShopDb {
    conn: Connection,
}

#[derive(Debug, Clone)]
pub struct ProductRow {
    pub id: String,
    pub name: String,
    pub sku: String,
    pub barcode: String,
    pub cost_minor: i64,
    pub price_minor: i64,
    pub stock_qty: i64,
    pub min_stock_qty: i64,
}

#[derive(Debug, Clone)]
pub struct SaleRow {
    pub receipt_number: String,
    pub customer_name: String,
    pub payment_method: String,
    pub total_minor: i64,
    pub balance_minor: i64,
    pub created_at: String,
}

#[derive(Debug, Clone)]
pub struct CustomerRow {
    pub id: String,
    pub name: String,
    pub phone: String,
    pub balance_minor: i64,
}

#[derive(Debug, Clone)]
pub struct SupplierRow {
    pub id: String,
    pub name: String,
    pub phone: String,
    pub outstanding_minor: i64,
}

#[derive(Debug, Clone)]
pub struct AuditRow {
    pub action: String,
    pub entity_type: String,
    pub details: String,
    pub created_at: String,
}

#[derive(Debug, Default, Clone)]
pub struct DashboardMetrics {
    pub revenue_minor: i64,
    pub today_sales_minor: i64,
    pub today_count: i64,
    pub total_products: i64,
    pub low_stock_count: i64,
    pub gross_profit_minor: i64,
    pub expenses_minor: i64,
    pub net_profit_minor: i64,
    pub udhaar_minor: i64,
    pub inventory_cost_minor: i64,
}

impl ShopDb {
    pub fn open_persistent() -> Result<Self, String> {
        let dir = data_dir();
        fs::create_dir_all(&dir).map_err(|e| format!("Cannot create data dir: {e}"))?;
        let path = db_path();
        if path.exists() {
            let _ = create_backup_copy(&path, "pre-start");
        }
        Self::open_at(&path)
    }

    pub fn open_at(path: &Path) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(|e| format!("SQLite open failed: {e}"))?;
        conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")
            .map_err(|e| format!("SQLite pragma failed: {e}"))?;
        let s = Self { conn };
        s.migrate()?;
        Ok(s)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")
            .map_err(|e| e.to_string())?;
        let s = Self { conn };
        s.migrate()?;
        Ok(s)
    }

    fn migrate(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "
                CREATE TABLE IF NOT EXISTS app_meta (
                  key TEXT PRIMARY KEY,
                  value TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS products (
                  id TEXT PRIMARY KEY,
                  name TEXT NOT NULL,
                  sku TEXT NOT NULL UNIQUE,
                  barcode TEXT NOT NULL DEFAULT '',
                  cost_minor INTEGER NOT NULL DEFAULT 0,
                  price_minor INTEGER NOT NULL DEFAULT 0,
                  stock_qty INTEGER NOT NULL DEFAULT 0,
                  min_stock_qty INTEGER NOT NULL DEFAULT 5,
                  is_archived INTEGER NOT NULL DEFAULT 0,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS inventory_movements (
                  id TEXT PRIMARY KEY,
                  product_id TEXT NOT NULL,
                  movement_type TEXT NOT NULL,
                  qty_delta INTEGER NOT NULL,
                  qty_after INTEGER NOT NULL,
                  note TEXT NOT NULL DEFAULT '',
                  created_at TEXT NOT NULL,
                  FOREIGN KEY (product_id) REFERENCES products(id)
                );
                CREATE TABLE IF NOT EXISTS customers (
                  id TEXT PRIMARY KEY,
                  name TEXT NOT NULL,
                  phone TEXT NOT NULL DEFAULT '',
                  balance_minor INTEGER NOT NULL DEFAULT 0,
                  created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS udhaar_transactions (
                  id TEXT PRIMARY KEY,
                  customer_id TEXT NOT NULL,
                  tx_type TEXT NOT NULL,
                  amount_minor INTEGER NOT NULL,
                  balance_after_minor INTEGER NOT NULL,
                  note TEXT NOT NULL DEFAULT '',
                  created_at TEXT NOT NULL,
                  FOREIGN KEY (customer_id) REFERENCES customers(id)
                );
                CREATE TABLE IF NOT EXISTS suppliers (
                  id TEXT PRIMARY KEY,
                  name TEXT NOT NULL,
                  phone TEXT NOT NULL DEFAULT '',
                  outstanding_minor INTEGER NOT NULL DEFAULT 0,
                  created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sales (
                  id TEXT PRIMARY KEY,
                  receipt_number TEXT NOT NULL UNIQUE,
                  customer_id TEXT,
                  payment_method TEXT NOT NULL,
                  total_minor INTEGER NOT NULL,
                  cost_minor INTEGER NOT NULL DEFAULT 0,
                  paid_minor INTEGER NOT NULL,
                  balance_minor INTEGER NOT NULL DEFAULT 0,
                  created_at TEXT NOT NULL,
                  FOREIGN KEY (customer_id) REFERENCES customers(id)
                );
                CREATE TABLE IF NOT EXISTS sale_items (
                  id TEXT PRIMARY KEY,
                  sale_id TEXT NOT NULL,
                  product_id TEXT NOT NULL,
                  product_name TEXT NOT NULL,
                  quantity INTEGER NOT NULL,
                  unit_price_minor INTEGER NOT NULL,
                  cost_minor INTEGER NOT NULL,
                  line_total_minor INTEGER NOT NULL,
                  FOREIGN KEY (sale_id) REFERENCES sales(id),
                  FOREIGN KEY (product_id) REFERENCES products(id)
                );
                CREATE TABLE IF NOT EXISTS expenses (
                  id TEXT PRIMARY KEY,
                  category TEXT NOT NULL,
                  description TEXT NOT NULL,
                  amount_minor INTEGER NOT NULL,
                  created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS audit_logs (
                  id TEXT PRIMARY KEY,
                  action TEXT NOT NULL,
                  entity_type TEXT NOT NULL,
                  details TEXT NOT NULL DEFAULT '',
                  created_at TEXT NOT NULL
                );
                ",
            )
            .map_err(|e| format!("Migration failed: {e}"))?;
        Ok(())
    }

    pub fn set_meta(&self, key: &str, value: &str) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO app_meta (key, value, updated_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                params![key, value, Utc::now().to_rfc3339()],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_meta(&self, key: &str) -> Option<String> {
        self.conn
            .query_row("SELECT value FROM app_meta WHERE key = ?1", params![key], |r| r.get(0))
            .optional()
            .ok()
            .flatten()
    }

    pub fn currency(&self) -> String {
        self.get_meta("currency").unwrap_or_else(|| "PKR".to_string())
    }

    pub fn save_entitlement(&self, ent: &LicenseEntitlement, api_url: &str) -> Result<(), String> {
        let json = serde_json::to_string(ent).map_err(|e| e.to_string())?;
        self.set_meta("license_entitlement", &json)?;
        self.set_meta("license_api_url", api_url)?;
        self.log_audit("license.activated", "terminal", &format!("shop={}", ent.shop_name))?;
        Ok(())
    }

    pub fn load_entitlement(&self) -> Option<LicenseEntitlement> {
        let raw = self.get_meta("license_entitlement")?;
        serde_json::from_str(&raw).ok()
    }

    pub fn log_audit(&self, action: &str, entity_type: &str, details: &str) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO audit_logs (id, action, entity_type, details, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![Uuid::new_v4().to_string(), action, entity_type, details, Utc::now().to_rfc3339()],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_product(
        &self,
        name: &str,
        sku: &str,
        barcode: &str,
        cost_minor: i64,
        price_minor: i64,
        opening_qty: i64,
        min_stock_qty: i64,
    ) -> Result<String, String> {
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let sku_up = sku.trim().to_uppercase();
        self.conn
            .execute(
                "INSERT INTO products (id, name, sku, barcode, cost_minor, price_minor, stock_qty, min_stock_qty, is_archived, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?9)",
                params![id, name.trim(), sku_up, barcode.trim(), cost_minor, price_minor, opening_qty, min_stock_qty, now],
            )
            .map_err(|e| format!("Add product failed: {e}"))?;
        if opening_qty != 0 {
            self.conn
                .execute(
                    "INSERT INTO inventory_movements (id, product_id, movement_type, qty_delta, qty_after, note, created_at)
                     VALUES (?1, ?2, 'opening', ?3, ?3, 'Opening stock', ?4)",
                    params![Uuid::new_v4().to_string(), id, opening_qty, now],
                )
                .map_err(|e| e.to_string())?;
        }
        self.log_audit("product.created", "product", &format!("{sku_up} {name}"))?;
        Ok(id)
    }

    pub fn list_products(&self) -> Result<Vec<ProductRow>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, name, sku, barcode, cost_minor, price_minor, stock_qty, min_stock_qty
                 FROM products WHERE is_archived = 0 ORDER BY name ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ProductRow {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    sku: r.get(2)?,
                    barcode: r.get(3)?,
                    cost_minor: r.get(4)?,
                    price_minor: r.get(5)?,
                    stock_qty: r.get(6)?,
                    min_stock_qty: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    pub fn adjust_stock(&self, product_id: &str, delta: i64, note: &str) -> Result<i64, String> {
        let current: i64 = self
            .conn
            .query_row("SELECT stock_qty FROM products WHERE id = ?1", params![product_id], |r| r.get(0))
            .map_err(|_| "Product not found.".to_string())?;
        let next = current + delta;
        if next < 0 {
            return Err(format!("Insufficient stock (available: {current})."));
        }
        let now = Utc::now().to_rfc3339();
        self.conn
            .execute("UPDATE products SET stock_qty = ?1, updated_at = ?2 WHERE id = ?3", params![next, now, product_id])
            .map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO inventory_movements (id, product_id, movement_type, qty_delta, qty_after, note, created_at)
                 VALUES (?1, ?2, 'adjustment', ?3, ?4, ?5, ?6)",
                params![Uuid::new_v4().to_string(), product_id, delta, next, note, now],
            )
            .map_err(|e| e.to_string())?;
        self.log_audit("inventory.adjusted", "product", &format!("delta={delta} after={next}"))?;
        Ok(next)
    }

    pub fn record_sale_single(
        &self,
        sku_or_barcode: &str,
        qty: i64,
        customer_id: Option<&str>,
        payment_method: &str,
    ) -> Result<(String, i64), String> {
        if qty <= 0 {
            return Err("Quantity must be at least 1.".into());
        }
        let prod: ProductRow = self
            .conn
            .query_row(
                "SELECT id, name, sku, barcode, cost_minor, price_minor, stock_qty, min_stock_qty
                 FROM products WHERE is_archived = 0 AND (UPPER(sku) = UPPER(?1) OR barcode = ?1) LIMIT 1",
                params![sku_or_barcode.trim()],
                |r| {
                    Ok(ProductRow {
                        id: r.get(0)?,
                        name: r.get(1)?,
                        sku: r.get(2)?,
                        barcode: r.get(3)?,
                        cost_minor: r.get(4)?,
                        price_minor: r.get(5)?,
                        stock_qty: r.get(6)?,
                        min_stock_qty: r.get(7)?,
                    })
                },
            )
            .map_err(|_| format!("Product '{sku_or_barcode}' not found."))?;

        if prod.stock_qty < qty {
            return Err(format!("Insufficient stock for '{}': available {}", prod.name, prod.stock_qty));
        }
        if payment_method == "udhaar" && customer_id.is_none() {
            return Err("Select a customer for Udhaar credit sale.".into());
        }

        let total_minor = prod.price_minor * qty;
        let cost_minor = prod.cost_minor * qty;
        let paid_minor = if payment_method == "udhaar" { 0 } else { total_minor };
        let balance_minor = total_minor - paid_minor;
        let cnt: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM sales", [], |r| r.get(0))
            .unwrap_or(0);
        let receipt = format!("INV-{:05}", cnt + 1);
        let sale_id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        let tx = self.conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO sales (id, receipt_number, customer_id, payment_method, total_minor, cost_minor, paid_minor, balance_minor, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![sale_id, receipt, customer_id, payment_method, total_minor, cost_minor, paid_minor, balance_minor, now],
        ).map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price_minor, cost_minor, line_total_minor)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![Uuid::new_v4().to_string(), sale_id, prod.id, prod.name, qty, prod.price_minor, prod.cost_minor, total_minor],
        ).map_err(|e| e.to_string())?;
        let new_stock = prod.stock_qty - qty;
        tx.execute(
            "UPDATE products SET stock_qty = ?1, updated_at = ?2 WHERE id = ?3",
            params![new_stock, now, prod.id],
        ).map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO inventory_movements (id, product_id, movement_type, qty_delta, qty_after, note, created_at)
             VALUES (?1, ?2, 'sale', ?3, ?4, ?5, ?6)",
            params![Uuid::new_v4().to_string(), prod.id, -qty, new_stock, format!("Sale {receipt}"), now],
        ).map_err(|e| e.to_string())?;
        if balance_minor > 0 {
            if let Some(cid) = customer_id {
                let prev_bal: i64 = tx
                    .query_row("SELECT balance_minor FROM customers WHERE id = ?1", params![cid], |r| r.get(0))
                    .map_err(|e| e.to_string())?;
                let next_bal = prev_bal + balance_minor;
                tx.execute("UPDATE customers SET balance_minor = ?1 WHERE id = ?2", params![next_bal, cid])
                    .map_err(|e| e.to_string())?;
                tx.execute(
                    "INSERT INTO udhaar_transactions (id, customer_id, tx_type, amount_minor, balance_after_minor, note, created_at)
                     VALUES (?1, ?2, 'credit_sale', ?3, ?4, ?5, ?6)",
                    params![Uuid::new_v4().to_string(), cid, balance_minor, next_bal, format!("Sale {receipt}"), now],
                ).map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        self.log_audit("sale.completed", "sale", &format!("{receipt} total_minor={total_minor}"))?;
        Ok((receipt, total_minor))
    }

    pub fn list_sales(&self) -> Result<Vec<SaleRow>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT s.receipt_number, COALESCE(c.name, 'Walk-in'), s.payment_method, s.total_minor, s.balance_minor, s.created_at
                 FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
                 ORDER BY s.created_at DESC LIMIT 30",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SaleRow {
                    receipt_number: r.get(0)?,
                    customer_name: r.get(1)?,
                    payment_method: r.get(2)?,
                    total_minor: r.get(3)?,
                    balance_minor: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    pub fn add_customer(&self, name: &str, phone: &str) -> Result<String, String> {
        let id = Uuid::new_v4().to_string();
        self.conn
            .execute(
                "INSERT INTO customers (id, name, phone, balance_minor, created_at) VALUES (?1, ?2, ?3, 0, ?4)",
                params![id, name.trim(), phone.trim(), Utc::now().to_rfc3339()],
            )
            .map_err(|e| e.to_string())?;
        self.log_audit("customer.created", "customer", name)?;
        Ok(id)
    }

    pub fn list_customers(&self) -> Result<Vec<CustomerRow>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, name, phone, balance_minor FROM customers ORDER BY name ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(CustomerRow {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    phone: r.get(2)?,
                    balance_minor: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    pub fn receive_udhaar_payment(&self, customer_id: &str, amount_minor: i64) -> Result<i64, String> {
        if amount_minor <= 0 {
            return Err("Payment must be greater than zero.".into());
        }
        let prev: i64 = self
            .conn
            .query_row("SELECT balance_minor FROM customers WHERE id = ?1", params![customer_id], |r| r.get(0))
            .map_err(|_| "Customer not found.".to_string())?;
        let next = (prev - amount_minor).max(0);
        let now = Utc::now().to_rfc3339();
        self.conn
            .execute("UPDATE customers SET balance_minor = ?1 WHERE id = ?2", params![next, customer_id])
            .map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO udhaar_transactions (id, customer_id, tx_type, amount_minor, balance_after_minor, note, created_at)
                 VALUES (?1, ?2, 'payment', ?3, ?4, 'Payment received', ?5)",
                params![Uuid::new_v4().to_string(), customer_id, -amount_minor, next, now],
            )
            .map_err(|e| e.to_string())?;
        self.log_audit("udhaar.payment", "customer", &format!("paid={amount_minor} bal={next}"))?;
        Ok(next)
    }

    pub fn add_supplier(&self, name: &str, phone: &str) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO suppliers (id, name, phone, outstanding_minor, created_at) VALUES (?1, ?2, ?3, 0, ?4)",
                params![Uuid::new_v4().to_string(), name.trim(), phone.trim(), Utc::now().to_rfc3339()],
            )
            .map_err(|e| e.to_string())?;
        self.log_audit("supplier.created", "supplier", name)?;
        Ok(())
    }

    pub fn list_suppliers(&self) -> Result<Vec<SupplierRow>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, name, phone, outstanding_minor FROM suppliers ORDER BY name ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SupplierRow {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    phone: r.get(2)?,
                    outstanding_minor: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    pub fn list_audit_logs(&self) -> Result<Vec<AuditRow>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT action, entity_type, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 40")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(AuditRow {
                    action: r.get(0)?,
                    entity_type: r.get(1)?,
                    details: r.get(2)?,
                    created_at: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    pub fn dashboard_metrics(&self) -> DashboardMetrics {
        let today = Utc::now().format("%Y-%m-%d").to_string();
        let revenue_minor: i64 = self.conn.query_row("SELECT COALESCE(SUM(total_minor), 0) FROM sales", [], |r| r.get(0)).unwrap_or(0);
        let cogs_minor: i64 = self.conn.query_row("SELECT COALESCE(SUM(cost_minor), 0) FROM sales", [], |r| r.get(0)).unwrap_or(0);
        let (today_sales_minor, today_count): (i64, i64) = self
            .conn
            .query_row(
                "SELECT COALESCE(SUM(total_minor), 0), COUNT(*) FROM sales WHERE created_at LIKE ?1",
                params![format!("{today}%")],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap_or((0, 0));
        let total_products: i64 = self.conn.query_row("SELECT COUNT(*) FROM products WHERE is_archived = 0", [], |r| r.get(0)).unwrap_or(0);
        let low_stock_count: i64 = self.conn.query_row("SELECT COUNT(*) FROM products WHERE is_archived = 0 AND stock_qty <= min_stock_qty", [], |r| r.get(0)).unwrap_or(0);
        let expenses_minor: i64 = self.conn.query_row("SELECT COALESCE(SUM(amount_minor), 0) FROM expenses", [], |r| r.get(0)).unwrap_or(0);
        let udhaar_minor: i64 = self.conn.query_row("SELECT COALESCE(SUM(balance_minor), 0) FROM customers", [], |r| r.get(0)).unwrap_or(0);
        let inventory_cost_minor: i64 = self.conn.query_row("SELECT COALESCE(SUM(cost_minor * stock_qty), 0) FROM products WHERE is_archived = 0", [], |r| r.get(0)).unwrap_or(0);

        let gross_profit_minor = revenue_minor - cogs_minor;
        let net_profit_minor = gross_profit_minor - expenses_minor;

        DashboardMetrics {
            revenue_minor,
            today_sales_minor,
            today_count,
            total_products,
            low_stock_count,
            gross_profit_minor,
            expenses_minor,
            net_profit_minor,
            udhaar_minor,
            inventory_cost_minor,
        }
    }

    pub fn integrity_check(&self) -> Result<String, String> {
        self.conn
            .query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())
    }

    pub fn manual_backup(&self) -> Result<PathBuf, String> {
        create_backup_copy(&db_path(), "manual")
    }
}

fn create_backup_copy(source: &Path, label: &str) -> Result<PathBuf, String> {
    if !source.exists() {
        return Err("Database file does not exist yet.".into());
    }
    let dir = backup_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("Backup dir error: {e}"))?;
    let stamp = Utc::now().format("%Y%m%d-%H%M%S");
    let target = dir.join(format!("shop-{label}-{stamp}.db"));
    fs::copy(source, &target).map_err(|e| format!("Backup copy failed: {e}"))?;
    Ok(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sqlite_product_sale_udhaar_and_integrity_work() {
        let db = ShopDb::open_in_memory().unwrap();
        assert_eq!(db.integrity_check().unwrap(), "ok");

        db.add_product("Sugar 1kg", "SUG-1", "896001", 12000, 15000, 10, 3)
            .unwrap();
        let cid = db.add_customer("Bilal", "0300-0000000").unwrap();
        let (receipt, total) = db.record_sale_single("896001", 2, Some(&cid), "udhaar").unwrap();
        assert_eq!(receipt, "INV-00001");
        assert_eq!(total, 30000);

        let metrics = db.dashboard_metrics();
        assert_eq!(metrics.revenue_minor, 30000);
        assert_eq!(metrics.gross_profit_minor, 6000);
        assert_eq!(metrics.udhaar_minor, 30000);

        let new_bal = db.receive_udhaar_payment(&cid, 10000).unwrap();
        assert_eq!(new_bal, 20000);
        assert_eq!(db.list_products().unwrap()[0].stock_qty, 8);
    }
}
