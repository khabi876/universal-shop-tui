# Contributing to Universal Shop TUI

1. Follow the milestone roadmap in `/docs/architecture.md`.
2. Never use floating-point arithmetic for monetary calculations; use `src/lib/money.ts` (integer minor units).
3. Never commit `.env` files, service account keys, or local `.db` files.
4. Keep UI components decoupled from database repositories and business services.
5. Run `npm run typecheck`, `npm test`, and `npm run build` before finalizing changes.
