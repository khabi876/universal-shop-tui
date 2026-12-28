# Changelog

All notable changes to Universal Shop TUI will be documented in this file.

## [1.0.0] - Complete Application (Milestones 1–15 Frontend + SQLite + Rules)

### Added
- **31-Table Normalized SQLite Schema & Migration Runner** (`src/db/migrations/001_initial.ts`, `src/db/migrate.ts`, `src/db/client.ts`) supporting both native Tauri 2 (`tauri-plugin-sql`) and WASM SQLite (`sql.js`).
- **Authentication & 6-Step Onboarding Wizard** (`OnboardingPage.tsx`, `LoginPage.tsx`) using PBKDF2-SHA256 password hashing and SHA-256 activation keys.
- **All 12 Working Modules + Admin Control:** Dashboard, Products, Stock/Inventory, Sales/POS, Udhaar/Credit, Suppliers & Purchases, Staff, QR Codes, Scanner, History & Audit, Themes, Settings/Expenses/Backup/LAN Sync, and Admin Control/Licensing.
- **Firestore Security Rules** (`firestore.rules`, `firebase.json`) compatible with Firebase Spark free tier.
- **Same-Wi-Fi WebSocket Sync Client** (`src/sync/lanSyncClient.ts`) with persistent SQLite `sync_operations` outbox.
- **Full SQLite Integration Tests** (`src/db/database.test.ts`) + UI/Shell tests (`AppShell.test.tsx`) + exact minor-unit money tests (`money.test.ts`).
- **Complete User Manual** (`docs/user-manual.md`).

## [0.2.0] - Milestone 2 (Claymorphism Design System & Application Shell)
- Reusable Claymorphism UI primitives, `ThemeProvider`, `Themes` module, collapsible `AppShell`, and `Ctrl+K` `CommandPalette`.

## [0.1.0] - Milestone 1 (Project Initialization & Architecture)
- Initialized React 19 + TypeScript + Vite + Tailwind CSS v4 project, Tauri 2 `src-tauri/` scaffold, exact minor-unit money math, and architecture documentation.
