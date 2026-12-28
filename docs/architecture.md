# Universal Shop TUI — Architecture

## Overview
Universal Shop TUI is a Windows-first, offline-first, multi-terminal desktop shop management application built with **Tauri 2 (Rust)**, **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **SQLite**, and **Firebase Spark-compatible Auth/Firestore**.

## Layered Architecture
```
A. Desktop Application Layer   (src-tauri/ — Tauri 2, Rust commands, window lifecycle, SQLite driver)
B. Presentation Layer          (src/components/, src/pages/, Claymorphism design tokens)
C. Business Logic Layer        (src/services/ — sales, inventory, products, udhaar, staff, reports)
D. Database Layer              (src/db/ — SQLite migrations, repository pattern, transactions)
E. Synchronization Layer       (src/sync/ — persistent outbox queue, Firestore sync, same-Wi-Fi WebSocket)
F. Authentication Layer        (src/auth/ — local PIN/password sessions + Firebase Auth)
G. Terminal Licensing Layer    (src/licensing/ — hashed activation keys, terminal limits, revocation)
H. Administrative Control      (src/pages/admin/ — shop registration, terminal management, audits)
```

## Financial Precision Standard
- All monetary values are stored and calculated as **integer minor units** (e.g. `100` paisa = `1.00 PKR`).
- Floating-point arithmetic is forbidden for totals, discounts, taxes, balances, and reports.
- See `src/lib/money.ts`.

## Free-Tier & Zero Paid Service Constraint
- **Local DB:** Embedded SQLite via `tauri-plugin-sql` (zero external cost).
- **Cloud:** Firebase Spark Plan (free tier) using client SDK + strict Firestore Security Rules.
- **No paid Cloud Functions** or Blaze-only features are introduced.
- **Local LAN sync:** Direct WebSocket peer/host sync on the same Wi-Fi network.

## Implementation Roadmap (15 Milestones)
1. Project initialization and architecture
2. Design system (Claymorphism) and application shell
3. SQLite database schema and migrations
4. Authentication and first-launch onboarding
5. Products and inventory modules
6. Sales / POS module
7. Customers, suppliers, purchases, and Udhaar modules
8. Staff, QR codes, scanner, and history modules
9. Admin control and terminal licensing
10. Offline-first synchronization outbox & Firestore sync
11. Same-Wi-Fi WebSocket multi-terminal synchronization
12. Reports, settings, backup, and recovery
13. Security rules and automated testing suite
14. Tauri 2 Windows packaging (NSIS/MSI)
15. Release preparation and final documentation
