# HTTP API & Routing

All routes are registered in `stashbin.go` (`setupApp` + `main`). Handlers live in `handler/api` and `handler/page`.

## Routes

| Method | Path | Handler | Notes |
|---|---|---|---|
| GET | `/` | `page.HomeHandler` | editor page |
| GET | `/about` | `page.AboutHandler` | static about page |
| GET | `/:slug` | `page.DocumentPageHandler` | renders paste, or password unlock shell when encrypted; `307 → /` if slug unknown |
| GET | `/raw/:slug` | `page.RawPageHandler` | `text/plain` body; `307 → /` if unknown |
| GET | `/health` | `api.HealthCheck` | `{"message":"ok"}` (no DB check) |
| POST | `/api/document` | `api.CreateDocument` | form body `content=...` |
| GET | `/api/document?key=` | `api.GetDocumentBySlug` | JSON with content |
| GET | `/assets/*`, `/images/*` | static | from `./public/` |
| GET | `/favicon.ico`, `/manifest.json`, `/robots.txt`, `/sitemap.xml` | files | from `./public/` |

## POST /api/document contract

```mermaid
sequenceDiagram
    participant B as Browser/htmx
    participant S as Server
    B->>S: POST /api/document, form content
    alt Hx-Request: true
        S-->>B: 201, header HX-Location: /{slug} (redirect via htmx)
    else plain API
        S-->>B: 201 {"ok":true,"message":..., "data":{"key","length","date"}}
    end
```

- Non-empty `content` enforced → `400 ErrContentEmpty`; bad body → `400 ErrInvalidBody`; DB failure → `500`.
- Optional `encrypted: true` requires `content` to start with `sb1.`, else `400 ErrInvalidEncryptedPayload` (see [../paste/encryption.md](../paste/encryption.md)). JSON response `data` includes `"encrypted": bool`.
- A `password` field is ignored — encryption is client-side only; the server never handles passwords. API callers must encrypt before POST and send the `sb1.` payload (helper `StashBin.encryptText` on any page); a plaintext `content` plus `password` is stored as plaintext.
- The htmx branch (when a client sends `Hx-Request: true`) still returns 201 with `HX-Location`; the web app's save flow now posts JSON via `fetch` instead.

## GET /api/document contract

- Missing `key` query param → `400 ErrNoKeyQuery`; unknown slug → `404 ErrDocumentNotFound`.
- Success → `{"ok":true,"message":...,"data":{"content":...,"encrypted":bool}}` (no key/views in the response). For encrypted docs `content` is the ciphertext blob.

## Cross-cutting middleware

- Rate limit: in-memory, 50 requests (global, all routes).
- Trailing slashes removed (Pre), panic recovery (Pre).
- Metrics middleware skips: `/assets`, `/images`, `/manifest.json`, `/robots.txt`, `/sitemap.xml`, `/metrics`, `/health`.
- Every handler receives `"db"` (*sqlx.DB) from context (see [../practices.md](../practices.md)).

Quirks:

- `/:slug` matches any single path segment, so unknown top-level paths render the "not found" page flow rather than a real 404 — they 307-redirect to `/` (see `handler/page/document.go`).
- `PostgreErrToResponse` in `utils/response` exists but handlers don't use it consistently; error mapping is manual per-handler.

Related: [document.md](../paste/document.md), [frontend.md](frontend.md).
