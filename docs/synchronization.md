# Synchronization Design

## Offline-First Principles
1. All reads are served locally from SQLite.
2. All writes commit locally first inside an atomic transaction alongside a `sync_operations` outbox row.
3. Pending operations are never deleted before explicit acknowledgement.
4. Every operation carries: `operation_id`, `shop_id`, `terminal_id`, `entity_id`, `operation_type`, `version`, `timestamp`, `payload`, `status`.

## Dual Sync Channels
- **Cloud Sync (Firestore Spark Plan):** Background push/pull for authorized terminals with exponential backoff retry.
- **Same-Wi-Fi LAN Sync (WebSocket):** Authenticated local host/peer exchange for instant multi-terminal updates without internet access.

## Conflict Handling
- Duplicate operations are prevented via unique `operation_id` idempotency checks.
- Financial transactions are append-only / immutable; corrections are posted as reversal or adjustment entries.
- Non-financial conflicting edits are recorded in `sync_conflicts` for explicit operator resolution.
