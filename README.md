# Universal Shop TUI

Complete, offline-first, multi-terminal shop management system built with **Tauri 2 (Rust)**, **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4 (Claymorphism)**, **SQLite**, and **Firebase (Spark-compatible)**.

## Quick Start
```powershell
npm install
npm run dev        # Run locally in browser with real sql.js SQLite
npm run typecheck  # Strict TypeScript check
npm test           # Run full Vitest + SQLite integration suite
npm run build      # Build production bundle
```

For native Windows desktop build (`.exe` / `.msi` / NSIS installer) once Rust & VS C++ Build Tools are installed:
```powershell
npm run tauri dev
npm run tauri build
```

See the full step-by-step guide in [User Manual](docs/user-manual.md).

## Documentation
- [User Manual & How-To Guide](docs/user-manual.md)
- [Architecture](docs/architecture.md)
- [Database Schema (31 Tables)](docs/database-schema.md)
- [Synchronization](docs/synchronization.md)
- [Licensing](docs/licensing.md)
- [Security](docs/security.md)

## License
MIT — see [LICENSE](LICENSE).
