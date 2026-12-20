# Paste Domain

The entire product domain is a single entity: the **Document** (a paste of text identified by a random slug, optionally encrypted in the browser with a password). No users, no accounts, no expiry.

- [document.md](document.md) — the Document entity end to end
- [encryption.md](encryption.md) — optional client-side AES-GCM encryption and unlock flow

Related: [web/http-api.md](../web/http-api.md) exposes it, [infra/database.md](../infra/database.md) stores it.
