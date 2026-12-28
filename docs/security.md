# Security Guidelines

- No Firebase Admin SDK credentials or private keys are ever bundled in the desktop frontend.
- Strict Firestore Security Rules isolate every shop's data by authenticated shop membership and active terminal status.
- Users cannot escalate their own administrative role.
- Revoked terminals are denied read/write access.
- Passwords/PINs are never stored in plaintext.
- Input validation uses Zod schemas before business logic and database writes.
- Audit logs record sensitive actions, stock adjustments, role changes, and financial events.
