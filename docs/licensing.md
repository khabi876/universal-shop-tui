# Terminal Licensing Design

- Every Windows terminal generates a unique UUID.
- Activation keys are generated cryptographically and stored as SHA-256 hashes (never plaintext in central storage).
- Each key is single-use, bound to a `shop_id`, and supports an optional expiry timestamp.
- Shop terminal limits and revocation status are enforced atomically in Firestore rules / trusted provisioning flow.
- Client-side checks improve UX but are never treated as the sole security boundary.
