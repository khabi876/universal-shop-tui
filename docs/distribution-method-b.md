# Universal Shop TUI — Standalone Windows Executable (Distribution Method B)

## 1. End-User Quick Start (Zero Dev Tools Required)
1. Download **`universal-shop-tui.exe`** from the GitHub Actions artifact (`Universal-Shop-TUI-Standalone-Windows`) or release page.
2. Double-click **`universal-shop-tui.exe`** (or run it inside Windows Terminal / PowerShell). No browser, Node.js, npm, or Rust installation is required.
3. On first launch, enter:
   - Your **Activation Key** (`XXXX-XXXX-XXXX-XXXX`) issued by the Central Admin Panel.
   - Your **Terminal Name** (defaults to your Windows PC name).
   - The **Central License API URL** provided by your administrator.
4. Once verified online, your local SQLite database is stored safely at:
   ```
   %LOCALAPPDATA%\UniversalShopTUI\data\shop.db
   ```
   Automatic backups are created before startup inside:
   ```
   %LOCALAPPDATA%\UniversalShopTUI\backups\
   ```

### Keyboard Controls
- **`1`–`9`**: Switch modules (`Dashboard`, `Products`, `Inventory`, `Sales / POS`, `Udhaar`, `Suppliers`, `Audit Log`, `Backup / Settings`, `License`)
- **`↑` / `↓`**: Move selection
- **`a`**: Add product / customer / supplier
- **`n`**: New sale (in Sales / POS)
- **`p`**: Receive Udhaar payment
- **`+` / `-`**: Quick stock adjust (in Inventory)
- **`b`**: Manual SQLite backup (in Backup / Settings)
- **`i`**: Run `PRAGMA integrity_check` (in Backup / Settings)
- **`r`**: Re-verify license online (in License)
- **`q`**: Quit cleanly

## 2. Offline Entitlement Policy
- **First-time activation MUST succeed online** against `license-api/`.
- After activation, temporary internet outages are allowed until the server-issued `offline_grace_until` timestamp (default: 7 days).
- If the admin revokes a terminal, the app locks immediately on the next online check.

## 3. Deploying the Trusted Server (`license-api/`, Free Tier)
1. Create a free Cloudflare account and D1 SQLite database (no paid billing required):
   ```bash
   cd license-api
   npx wrangler d1 create universal-shop-licenses
   npx wrangler d1 execute universal-shop-licenses --file=schema.sql
   npx wrangler secret put ADMIN_API_TOKEN
   npx wrangler deploy
   ```
2. Uncomment the `[[d1_databases]]` block in `license-api/wrangler.toml` with your database ID before deploying.

## 4. Running the Standalone Central Admin Web Panel (`admin-web/`)
```bash
cd admin-web
npm install
npm run dev
```
Open `http://localhost:1430`, enter your deployed `license-api` URL and `ADMIN_API_TOKEN` (stored only in browser `sessionStorage`), and manage keys/terminals across all shops.
