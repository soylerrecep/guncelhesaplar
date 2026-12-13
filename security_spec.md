# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every workspace (`users/{userId}`) and all subcollections (`companies`, `invoices`, `payments`) are strictly owned by `request.auth.uid == userId`, and writes require `request.auth.token.email_verified == true`.
2. **No Orphaned Records**: An `Invoice` or `Payment` document cannot be created unless its referenced `companyId` corresponds to a valid `CompanyAccount` document under `/users/$(userId)/companies/$(companyId)` (`existsAfter` check supports atomic batch migrations and restores).
3. **Immutability**: `id`, `ownerId`/`uid`, `companyId` (on transactions), and `createdAt` cannot be modified after document creation.
4. **Server Timestamps**: All `createdAt` (on create) and `updatedAt` (on create and update) fields MUST equal `request.time`.
5. **Path & Payload Hardening**: Document IDs are strictly bounded (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`), all string fields have explicit `.size()` ceilings, and arrays (`customColumns`, `invoiceColumnOrder`, `paymentColumnOrder`) are bounded by `.size()` and validated for element types.
6. **Zero Ghost Fields**: Both `create` (`keys().hasAll(...) && keys().hasOnly(...)`) and `update` (`affectedKeys().hasOnly(...)`) enforce strict field allowlists.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Any operation with `request.auth == null`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create a company or invoice.
3. **Cross-Tenant Access**: Authenticated User B attempting to `get`, `list`, `create`, `update`, or `delete` under `/users/userA/...`.
4. **Identity Spoofing on Create**: User A creating a company with `ownerId: "userB"`.
5. **Ghost Field Injection (Shadow Write)**: Creating an invoice with an extra `isAdmin: true` or `bypassAudit: true` field.
6. **Orphaned Invoice Create**: Creating an invoice referencing a non-existent `companyId: "comp-fake-999"`.
7. **ID Poisoning**: Creating a company with path ID `"../../etc/passwd"` or a 500-char ID string.
8. **Timestamp Forgery**: Creating a payment with client-supplied `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
9. **Immutable Field Mutation**: Updating an existing invoice to change `ownerId`, `companyId`, or `createdAt`.
10. **Denial of Wallet String Flood**: Updating a company's `notes` field with a 50,000-character string (`> 2000`).
11. **Unbounded Array Flood**: Updating a company's `customColumns` list with 100 items (`> 30`).
12. **Invalid Payment Method / Negative Grid Column**: Creating a payment with `paymentMethod: "Crypto"` or a company with `gridCol: 99`.
