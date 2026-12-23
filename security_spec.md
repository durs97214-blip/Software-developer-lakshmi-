# Security Specification — Software Developer Lakshmi

## Core Data Invariants
1. Every document across all collections (`users`, `projects`, `animations`, `products`, `orders`, `customers`, `emailLogs`, `sslChecks`, `deployments`, `androidApps`, `googleBusiness`) belongs to a single authenticated `ownerId` matching `request.auth.uid` (or a verified admin in `/admins/{uid}`).
2. No unauthenticated access or cross-user PII (`email`, `phone`, `address`) reads are permitted.
3. Every `create` requires `keys().hasAll(...)` and `keys().hasOnly(...)` with strict string `.size()` limits, numeric bounds, and `request.time` server timestamps.
4. Every `update` validates the full entity shape via `isValid[Entity](incoming())`, verifies `ownerId` and `createdAt` remain immutable, and explicitly allowlists changed keys via `affectedKeys().hasOnly(...)`.
5. Every `list` query explicitly enforces `resource.data.ownerId == request.auth.uid` (or `isAdmin()`), never delegating isolation solely to client code.

## Adversarial Payloads Denied by Rules
1. Unauthenticated read of `/projects` or `/customers`
2. Cross-user `get` of `/users/{otherUid}`
3. Shadow field injection (`isAdmin: true`) on `/users/{uid}` create/update
4. Forged `ownerId` on `/projects/{id}` create
5. Modifying `ownerId` or `createdAt` during `/projects/{id}` update
6. Unverified email spoofing admin access
7. Oversized ID poisoning (`> 128 chars` or special characters)
8. Oversized string payload in `name` or `description`
9. Negative `price` or `stock` on `/products/{id}`
10. Invalid hex color on `/animations/{id}` or `/androidApps/{id}`
11. Arbitrary status enum injection on `/orders/{id}` or `/customers/{id}`
12. Client-forged timestamps instead of `request.time`
