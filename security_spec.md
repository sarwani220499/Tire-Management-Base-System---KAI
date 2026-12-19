# TMS Firestore Security Specification

## 1. Data Invariants
1. **Verified Identity & Active Role**: Every read or write to operational collections requires `request.auth != null`, `request.auth.token.email_verified == true`, and an active user record in `/users/{uid}` (or the bootstrapped admin email `asarwaniabdan@gmail.com`).
2. **PII Isolation**: User records containing email addresses (`/users/{uid}`) may only be read by the account owner or `Super Admin`. Self-signup cannot self-assign `Super Admin` unless the verified email matches the bootstrapped administrator.
3. **Immutable Historical Logs**: `tyre_transactions`, `change_vessels`, `pm_meter_logs`, `tyre_consumptions`, `tyre_stock_movements`, and `audit_logs` are append-only operational ledgers; client updates and deletes are denied (`allow update, delete: if false`) so historical transactions are never silently overwritten.
4. **Schema & Size Bounds**: Every document write passes a dedicated `isValid<Entity>(data)` blueprint validator enforcing required fields, strict `hasOnly()` allowlists (blocking shadow fields), string length limits, and regex-validated document IDs (`^[a-zA-Z0-9_\-\.]+$`).
5. **Role Separation**:
   - `Super Admin`: Full access including user role management and master data.
   - `Tyre Engineer`: Master data, unit population, vessel changes, remove & install, inspection, repair approval, scrap approval.
   - `Tyre Admin`: Unit population, vessel changes, remove & install, inspections, repairs, scrap entry, stock updates.
   - `Tyre Mechanic`: Remove & install transactions, running inspections, repair work updates.
   - `Warehouse`: New tyre receiving, spare/stock status management, consumables.
   - `Management`: Read-only access across operational dashboards, lifetime analytics, and reports.

## 2. Adversarial "Dirty Dozen" Payloads Blocked
1. **Privilege Escalation on Signup**: Creating `/users/{uid}` with `role: "Super Admin"` from a non-admin email -> DENIED.
2. **Shadow Field Injection**: Creating `/master_tyres/{sn}` with extra field `isBypassed: true` -> DENIED by `hasOnly(...)`.
3. **Unverified Email Token**: Write attempt with `email_verified: false` -> DENIED.
4. **Cross-User PII Scraping**: `get` or `list` on `/users/{otherUid}` by a `Tyre Mechanic` -> DENIED.
5. **ID Poisoning**: Document ID exceeding 128 chars or containing path-traversal characters -> DENIED by `isValidId()`.
6. **Negative Meter / Lifetime Injection**: Setting `accumulatedLifetimeKm: -500` or `km: -10` -> DENIED.
7. **Historical Ledger Tampering**: Updating or deleting an existing `/tyre_transactions/{txId}` or `/audit_logs/{id}` -> DENIED.
8. **Management Write Bypass**: `Management` role attempting to create a Remove & Install transaction -> DENIED.
9. **Terminal Scrap Re-open**: Non-admin attempting to alter an `Approved` scrap record -> DENIED.
10. **Invalid Status Transition**: Setting `/master_tyres/{sn}.status` to an unlisted enum `"LOST"` -> DENIED.
11. **Oversized String Exhaustion**: Injecting a 10KB string into `jobRemarks` or `scrapReason` -> DENIED by `.size() <= 240`.
12. **Unauthenticated Collection Dump**: Unauthenticated `list` on `/master_tyres` or `/tyre_transactions` -> DENIED.
