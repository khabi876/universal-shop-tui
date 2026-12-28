# Database Schema Design (SQLite)

Universal Shop TUI uses a normalized SQLite relational schema with:
- UUID v4 primary keys (`TEXT PRIMARY KEY`)
- Foreign keys enforced (`PRAGMA foreign_keys = ON;`)
- ISO-8601 UTC timestamps (`created_at`, `updated_at`)
- Integer minor-unit monetary columns (`*_minor INTEGER NOT NULL`)
- Soft deletion (`is_archived` / `deleted_at`) where appropriate
- Immutable financial transaction history (corrective entries instead of hard deletes)

## Planned Tables (31)
1. `shops`
2. `users`
3. `user_roles`
4. `terminals`
5. `terminal_permissions`
6. `activation_records`
7. `products`
8. `product_categories`
9. `product_variants`
10. `inventory`
11. `inventory_movements`
12. `sales`
13. `sale_items`
14. `customers`
15. `customer_payments`
16. `suppliers`
17. `purchases`
18. `purchase_items`
19. `supplier_payments`
20. `employees`
21. `expenses`
22. `cash_registers`
23. `cash_movements`
24. `udhaar_accounts`
25. `udhaar_transactions`
26. `qr_codes`
27. `audit_logs`
28. `sync_operations`
29. `sync_conflicts`
30. `application_settings`
31. `enabled_modules`

Migrations will be implemented in Milestone 3 inside `src/db/migrations/`.
