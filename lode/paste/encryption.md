# Client-side Encryption (optional password)

Encrypted pastes are produced and read entirely in the browser (`public/assets/app.js`, loaded on every page with `?v=1` cache-busting). The server only stores an opaque blob and never sees the password or plaintext.

## Payload format

`sb1.` + base64url (no padding) of `salt(16) || iv(12) || ciphertext+tag`

- KDF: PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte random salt → AES-256-GCM key.
- Cipher: AES-256-GCM, 12-byte random IV; WebCrypto appends the 16-byte auth tag to the ciphertext.
- Plaintext is UTF-8 (`TextEncoder`), so unicode works.
- Server validates only the `sb1.` prefix (`ErrInvalidEncryptedPayload`), nothing about the ciphertext internals. A `password` field in an API request is simply ignored — the server never sees or handles passwords, and never encrypts for you.

## Browser-only by design (API contract)

Encryption lives in `public/assets/app.js` and runs on the visitor's machine; the server never receives a password. Consequences for API callers:

- A `password` field is ignored — encryption is client-side only; the server never handles passwords. Warning for API callers: `{"content":"text","password":"x"}` still stores plaintext; encrypt before POST and send the `sb1.` payload (helper `StashBin.encryptText` on any page).
- To create an encrypted paste via the API, the client must encrypt itself. In any StashBin page (or a copy of `app.js`) use `StashBin.encryptText(text, password)` and send:
  ```js
  fetch("/api/document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: payload, encrypted: true }),
  });
  ```
- `GET /api/document?key=<slug>` returns `{content, encrypted}` — the `sb1.` payload for encrypted docs; decrypt with `StashBin.decryptText(content, password)`. `/raw/:slug` also returns the payload.
- This is the same split as Spacebin's encrypted pastes: server stores ciphertext, clients bring their own encryption; the payload format is public so API users can reimplement it (PBKDF2-HMAC-SHA256 600k, salt 16 bytes, IV 12 bytes, AES-256-GCM).
- About page (`view/about.templ`) documents this for visitors, including the JS helper snippet.

## Create flow

```mermaid
sequenceDiagram
    participant B as Browser (app.js)
    participant S as Server
    B->>B: password (>=8 chars) + text → encryptText → "sb1...."
    B->>S: POST /api/document {"content":"sb1....","encrypted":true}
    S-->>B: 201 {"data":{"key":...}}
    B->>B: location = /{key}
```

- Password input `#paste-password` has no `name` attribute and is only read by JS; it never enters a form serialization or request.
- No password → JSON body has plain `content`, `encrypted: false` (existing behaviour).
- Save is a single JS path (`savePaste()`, Ctrl/Cmd+S or Save button) using `fetch`; htmx only powers `hx-boost` navigation now.

## Unlock flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    B->>S: GET /{slug}
    S-->>B: Encrypted shell (no content embedded)
    B->>S: GET /api/document?key={slug}
    S-->>B: {"content":"sb1....","encrypted":true}
    B->>B: PBKDF2(password, salt) → AES-GCM decrypt
    B->>B: render line numbers (textContent only)
```

- `DocumentPageHandler` renders `view.Encrypted(slug)` when `doc.Encrypted`, otherwise the normal `view.Document`.
- Wrong password → GCM auth tag failure → "Wrong password." (same message for corrupted payload). No retry limiter client-side.
- Decrypted text is inserted with `textContent` (never `innerHTML`), then `#unlock-view` is removed and `#document-view` unhidden.
- Reload asks for the password again; nothing is kept in localStorage/sessionStorage.
- `icons.Tools(slug, false)` hides the RAW button on encrypted pages. `/raw/:slug` still returns the ciphertext blob; API GET returns ciphertext + `encrypted: true`.
- No unlock endpoint, no cookie, no password hash server-side.

## Invariants / limits

- Server and DB operator cannot read encrypted content; they still see size, timestamps, IP and request metadata.
- Forgot password = lost paste (no recovery).
- Weak passwords can be brute-forced offline by anyone holding the ciphertext; PBKDF2 600k only slows it. Min 8 chars is enforced client-side only.
- Client trusts the served `app.js`: a compromised server/XSS can capture the password before encryption (documented on About).
- Plain legacy documents (`encrypted=false`) are untouched.
- Node tests: `tests/crypto.test.mjs` imports `public/assets/app.js` and exercises roundtrip, random salt/IV, wrong password, malformed payload.

Related: [document.md](document.md), [../web/frontend.md](../web/frontend.md), [../web/http-api.md](../web/http-api.md).
