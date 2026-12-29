use crate::db::{
    AuditRow, CustomerRow, DashboardMetrics, ProductRow, SaleRow, ShopDb, SupplierRow,
};
use crate::license::{
    activate_online, default_api_url, is_offline_grace_valid, verify_online, LicenseEntitlement,
};
use crate::money::parse_minor;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Screen {
    Dashboard,
    Products,
    Inventory,
    SalesPos,
    Udhaar,
    Suppliers,
    History,
    Settings,
    License,
}

impl Screen {
    pub const ALL: [Screen; 9] = [
        Screen::Dashboard,
        Screen::Products,
        Screen::Inventory,
        Screen::SalesPos,
        Screen::Udhaar,
        Screen::Suppliers,
        Screen::History,
        Screen::Settings,
        Screen::License,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Screen::Dashboard => "1 Dashboard",
            Screen::Products => "2 Products",
            Screen::Inventory => "3 Inventory",
            Screen::SalesPos => "4 Sales / POS",
            Screen::Udhaar => "5 Udhaar",
            Screen::Suppliers => "6 Suppliers",
            Screen::History => "7 Audit Log",
            Screen::Settings => "8 Backup/Set",
            Screen::License => "9 License",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum InputMode {
    Normal,
    AddProduct,
    NewSale,
    AddCustomer,
    UdhaarPayment,
    AddSupplier,
}

pub struct App {
    pub db: ShopDb,
    pub screen: Screen,
    pub input_mode: InputMode,
    pub should_quit: bool,

    // License / activation gate
    pub entitlement: Option<LicenseEntitlement>,
    pub activation_key_input: String,
    pub terminal_name_input: String,
    pub api_url_input: String,
    pub activation_focus: usize, // 0=key, 1=terminal, 2=api_url
    pub license_banner: String,

    // Cached view data
    pub metrics: DashboardMetrics,
    pub products: Vec<ProductRow>,
    pub sales: Vec<SaleRow>,
    pub customers: Vec<CustomerRow>,
    pub suppliers: Vec<SupplierRow>,
    pub audits: Vec<AuditRow>,
    pub selected_idx: usize,

    // Status message
    pub status_msg: String,
    pub status_is_error: bool,

    // Generic modal form buffers (up to 4 fields)
    pub form_fields: [String; 4],
    pub form_focus: usize,
}

impl App {
    pub fn new(db: ShopDb) -> Self {
        let mut ent = db.load_entitlement();
        let api_url = db
            .get_meta("license_api_url")
            .unwrap_or_else(default_api_url);
        let mut banner = String::new();

        if let Some(existing) = ent.clone() {
            match verify_online(&api_url, &existing.terminal_id) {
                Ok(refreshed) => {
                    let _ = db.save_entitlement(&refreshed, &api_url);
                    ent = Some(refreshed);
                    banner = "Verified online with central license server.".to_string();
                }
                Err((true, msg)) => {
                    // Hard server revocation/rejection -> lock app
                    ent = None;
                    banner = format!("LOCKED: {msg}");
                }
                Err((false, msg)) => {
                    if is_offline_grace_valid(&existing) {
                        banner = format!("Offline grace active until {}", existing.offline_grace_until);
                    } else {
                        ent = None;
                        banner = format!("Offline grace expired — connect online. ({msg})");
                    }
                }
            }
        } else {
            banner = "Enter an admin-issued activation key to unlock this terminal.".to_string();
        }

        let terminal_name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "Windows-PC".into());
        let mut app = Self {
            db,
            screen: Screen::Dashboard,
            input_mode: InputMode::Normal,
            should_quit: false,
            entitlement: ent,
            activation_key_input: String::new(),
            terminal_name_input: terminal_name,
            api_url_input: api_url,
            activation_focus: 0,
            license_banner: banner,
            metrics: DashboardMetrics::default(),
            products: Vec::new(),
            sales: Vec::new(),
            customers: Vec::new(),
            suppliers: Vec::new(),
            audits: Vec::new(),
            selected_idx: 0,
            status_msg: "Ready. Press 1-9 to switch views, q to quit.".to_string(),
            status_is_error: false,
            form_fields: [String::new(), String::new(), String::new(), String::new()],
            form_focus: 0,
        };
        app.refresh_all();
        app
    }

    pub fn is_activated(&self) -> bool {
        self.entitlement.is_some()
    }

    pub fn currency(&self) -> String {
        self.db.currency()
    }

    pub fn set_ok(&mut self, msg: impl Into<String>) {
        self.status_msg = msg.into();
        self.status_is_error = false;
    }

    pub fn set_err(&mut self, msg: impl Into<String>) {
        self.status_msg = msg.into();
        self.status_is_error = true;
    }

    pub fn refresh_all(&mut self) {
        self.metrics = self.db.dashboard_metrics();
        self.products = self.db.list_products().unwrap_or_default();
        self.sales = self.db.list_sales().unwrap_or_default();
        self.customers = self.db.list_customers().unwrap_or_default();
        self.suppliers = self.db.list_suppliers().unwrap_or_default();
        self.audits = self.db.list_audit_logs().unwrap_or_default();
    }

    pub fn submit_activation(&mut self) {
        let key = self.activation_key_input.trim().to_string();
        let term = self.terminal_name_input.trim().to_string();
        let api = self.api_url_input.trim().to_string();
        if key.is_empty() {
            self.license_banner = "Please enter your activation key.".to_string();
            return;
        }
        match activate_online(&api, &key, &term) {
            Ok(ent) => {
                if let Err(e) = self.db.save_entitlement(&ent, &api) {
                    self.license_banner = format!("Activation verified but DB save failed: {e}");
                    return;
                }
                self.license_banner = format!("Activated for '{}'", ent.shop_name);
                self.entitlement = Some(ent);
                self.refresh_all();
                self.set_ok("Terminal activated and unlocked.");
            }
            Err(err) => {
                self.license_banner = format!("Error: {err}");
            }
        }
    }

    pub fn reverify_license(&mut self) {
        if let Some(ent) = self.entitlement.clone() {
            match verify_online(&self.api_url_input, &ent.terminal_id) {
                Ok(refreshed) => {
                    let _ = self.db.save_entitlement(&refreshed, &self.api_url_input);
                    self.entitlement = Some(refreshed);
                    self.license_banner = "Online re-verification succeeded.".to_string();
                    self.set_ok("License refreshed from server.");
                }
                Err((true, msg)) => {
                    self.entitlement = None;
                    self.license_banner = format!("LOCKED: {msg}");
                }
                Err((false, msg)) => {
                    self.set_err(msg);
                }
            }
        }
    }

    pub fn open_form(&mut self, mode: InputMode, defaults: [&str; 4]) {
        self.input_mode = mode;
        self.form_fields = [
            defaults[0].to_string(),
            defaults[1].to_string(),
            defaults[2].to_string(),
            defaults[3].to_string(),
        ];
        self.form_focus = 0;
    }

    pub fn submit_form(&mut self) {
        let mode = self.input_mode.clone();
        match mode {
            InputMode::AddProduct => {
                let name = self.form_fields[0].trim().to_string();
                let sku = self.form_fields[1].trim().to_string();
                let price = parse_minor(&self.form_fields[2]);
                let qty = self.form_fields[3].trim().parse::<i64>().unwrap_or(0);
                if name.is_empty() || sku.is_empty() {
                    self.set_err("Product name and SKU are required.");
                    return;
                }
                match price {
                    Ok(price_minor) => {
                        match self.db.add_product(&name, &sku, &sku, 0, price_minor, qty, 5) {
                            Ok(_) => {
                                self.refresh_all();
                                self.set_ok(format!("Added product '{name}' ({sku})."));
                                self.input_mode = InputMode::Normal;
                            }
                            Err(e) => self.set_err(e),
                        }
                    }
                    Err(e) => self.set_err(e),
                }
            }
            InputMode::NewSale => {
                let code = self.form_fields[0].trim().to_string();
                let qty = self.form_fields[1].trim().parse::<i64>().unwrap_or(1);
                let method = if self.form_fields[2].trim().eq_ignore_ascii_case("udhaar") {
                    "udhaar"
                } else {
                    "cash"
                };
                let cid = if method == "udhaar" {
                    self.customers.get(self.selected_idx).map(|c| c.id.clone())
                } else {
                    None
                };
                match self.db.record_sale_single(&code, qty, cid.as_deref(), method) {
                    Ok((receipt, _)) => {
                        self.refresh_all();
                        self.set_ok(format!("Sale completed: {receipt}"));
                        self.input_mode = InputMode::Normal;
                    }
                    Err(e) => self.set_err(e),
                }
            }
            InputMode::AddCustomer => {
                let name = self.form_fields[0].trim().to_string();
                let phone = self.form_fields[1].trim().to_string();
                if name.is_empty() {
                    self.set_err("Customer name is required.");
                    return;
                }
                match self.db.add_customer(&name, &phone) {
                    Ok(_) => {
                        self.refresh_all();
                        self.set_ok(format!("Added customer '{name}'."));
                        self.input_mode = InputMode::Normal;
                    }
                    Err(e) => self.set_err(e),
                }
            }
            InputMode::UdhaarPayment => {
                let Some(cust) = self.customers.get(self.selected_idx) else {
                    self.set_err("Select a customer first.");
                    return;
                };
                let cid = cust.id.clone();
                match parse_minor(&self.form_fields[0]) {
                    Ok(amt) => match self.db.receive_udhaar_payment(&cid, amt) {
                        Ok(_) => {
                            self.refresh_all();
                            self.set_ok("Udhaar payment recorded.");
                            self.input_mode = InputMode::Normal;
                        }
                        Err(e) => self.set_err(e),
                    },
                    Err(e) => self.set_err(e),
                }
            }
            InputMode::AddSupplier => {
                let name = self.form_fields[0].trim().to_string();
                let phone = self.form_fields[1].trim().to_string();
                if name.is_empty() {
                    self.set_err("Supplier name is required.");
                    return;
                }
                match self.db.add_supplier(&name, &phone) {
                    Ok(_) => {
                        self.refresh_all();
                        self.set_ok(format!("Added supplier '{name}'."));
                        self.input_mode = InputMode::Normal;
                    }
                    Err(e) => self.set_err(e),
                }
            }
            InputMode::Normal => {}
        }
    }

    pub fn active_list_len(&self) -> usize {
        match self.screen {
            Screen::Products | Screen::Inventory => self.products.len(),
            Screen::SalesPos => self.sales.len(),
            Screen::Udhaar => self.customers.len(),
            Screen::Suppliers => self.suppliers.len(),
            Screen::History => self.audits.len(),
            _ => 0,
        }
    }
}
