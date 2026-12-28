# Universal Shop TUI — User Manual & How To Run

## 1. How to Launch the App Right Now (Without Rust/MSVC)
```powershell
cd c:\Users\malik\Downloads\universal-shop-tui
npm install
npm run dev
```
Then open `http://localhost:1420` in your browser. In web mode, Universal Shop TUI runs the real **SQLite engine (`sql.js` WASM)** persisted automatically in IndexedDB.

## 2. How to Build the Native Windows Desktop App (.exe / .msi / NSIS)
Install the two native prerequisites on Windows:
1. **Rust Toolchain (`stable-msvc`)**: https://rustup.rs
2. **Microsoft Visual Studio C++ Build Tools** (select *Desktop development with C++*): https://visualstudio.microsoft.com/visual-cpp-build-tools/

Then run:
```powershell
cd c:\Users\malik\Downloads\universal-shop-tui
npm run tauri dev      # Launch native Windows desktop window
npm run tauri build    # Build Windows NSIS/MSI installer in src-tauri/target/release/bundle/
```
Inside the native Tauri 2 app, data is stored directly on disk in `sqlite:universal_shop.db` via `tauri-plugin-sql`.

## 3. First-Launch Setup (Onboarding Wizard)
1. Click **Create New Shop**.
2. Enter your **Shop Name**, **Owner Name**, **Category**, **Phone**, **Currency** (default `PKR`), and **Time Zone** (`Asia/Karachi`).
3. Choose which of the 12 modules to activate.
4. Create your **Administrator username & password** (hashed with PBKDF2-SHA256).
5. Name your primary Windows PC (an activation key is auto-generated and hashed with SHA-256).
6. Click **Initialize Shop & Launch**.

## 4. Daily Operations Guide
- **Add Products (`Products`):** Create categories, enter SKU, barcode, purchase cost, selling price, opening stock, and low-stock alert threshold. Export anytime via **Export CSV**.
- **Adjust Stock (`Stock / Inventory`):** Record adjustments, transfers, or count reconciliations. Negative stock is blocked, and every change appends an immutable `inventory_movements` entry.
- **Make a Sale (`Sales / POS`):** Search or scan a barcode + press `Enter`. Select customer (required for **Udhaar / Credit** sales), choose payment method (`Cash`, `Card`, `Bank Transfer`, `Udhaar`, `Mixed`), apply discount/tax, and click **Complete Sale**. Click **Print Receipt** or **Refund** later in Sales History.
- **Customer Credit (`Udhaar / Credit`):** Add customers, view live balances, click **Receive** to record payments, and audit the immutable ledger.
- **Suppliers (`Suppliers`):** Add suppliers, click **Record Purchase** to automatically increase inventory stock, and click **Pay** to settle balances.
- **Staff (`Staff`):** Add employees, assign roles (`Admin`, `Manager`, `Cashier`), create optional login credentials, or disable accounts.
- **QR Codes (`QR Codes`):** Select any product to generate a scannable QR code, **Export PNG**, or **Print Label**.
- **Scanner (`Scanner`):** Focus the input box and scan with any USB keyboard-emulating barcode/QR scanner for instant price and stock lookup.
- **History (`History & Audit`):** Filter and export CSV of all audited actions.
- **Themes (`Themes`):** Switch between Light, Dark, and System Claymorphism modes.
- **Settings & Backup (`Settings`):** Update shop profile/tax %, toggle enabled modules, record shop **Expenses** (automatically subtracted from Net Profit), run **PRAGMA integrity_check**, **Download Backup (.db)**, restore from a `.db` file, and connect to a **Same-Wi-Fi WebSocket** LAN sync host.
- **Multi-Terminal Licensing (`Admin Control`):** Generate single-use activation keys (copied once, stored only as SHA-256 hash), delete unused keys, activate additional PCs within your terminal limit, revoke terminals, and inspect the persistent offline sync outbox.

## 5. Keyboard Shortcuts
- `Ctrl + K`: Open Global Command Palette (jump to any module or switch theme).
- `Escape`: Close any open dialog.
- `Enter` (in Scanner / POS search): Instant barcode/SKU lookup & add to cart.

## 6. Optional Firebase Cloud Configuration (Spark Free Tier)
1. Create a free Firebase project (Spark plan) with Authentication and Cloud Firestore.
2. Copy `.env.example` to `.env` and fill in your public `VITE_FIREBASE_*` keys.
3. Deploy `firestore.rules` (enforces shop isolation, active terminal checks, append-only sales/Udhaar ledgers, and blocks self-role escalation).
4. For local rule testing with the Firebase Emulator Suite (requires Java on `PATH`):
   ```powershell
   npx firebase-tools emulators:start
   ```
