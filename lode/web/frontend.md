# Frontend (templ + htmx + Tailwind)

## Structure

- `view/*.templ` — pages: `Home` (editor), `Document` (paste view), `Encrypted` (password shell), `About`
- `view/layout/` — `BaseLayout`, `Header` (takes `templ.Component` children, e.g. save/tools buttons), `Footer`
- `view/icons/` — inline SVG icon components (Save, Tools(slug, showRaw))
- `public/assets/app.js` — client script: WebCrypto helpers (`globalThis.StashBin`), `savePaste()`, `unlockPaste()`; loaded with `?v=1` in `BaseLayout` (bump on every JS change, static cache is 4h). DOM wiring is guarded by `typeof document !== "undefined"` so Node can import it in tests.
- Generated `*_templ.go` files sit next to sources; git-ignored, never edited (see [../practices.md](../practices.md))

## Save flow (Home)

```html
<form id="editor-form" onsubmit="event.preventDefault(); savePaste()">
  <input id="paste-password" type="password" ... /> <!-- no name attr; never serialized -->
  <textarea name="content" id="editor" ...></textarea>
</form>
```

- `savePaste()` in `public/assets/app.js` handles Save button (`onclick`) and Ctrl/Cmd+S (document keydown listener). If `#paste-password` is non-empty (≥8 chars), it encrypts the text with `encryptText` and POSTs JSON `{content: "sb1....", encrypted: true}`; otherwise plain `{content, encrypted:false}`. Then `location.href = "/" + key`. Save errors show in `#save-error`.
- htmx is no longer used for saving; it remains for `hx-boost` navigation. The old inline Ctrl+S script was removed.

## Encrypted view

- `view/encrypted.templ` (`view.Encrypted(slug)`) renders `#unlock-form` (plain form, `onsubmit` calls `unlockPaste()`, `data-slug`) and a hidden `#document-view`.
- `unlockPaste()` fetches `/api/document?key=<slug>`, runs `decryptText(payload, password)`, and `sbRenderDocument` builds the same line-number gutter + `<pre>` layout client-side using `textContent` (no `innerHTML`). On success the unlock view is removed; on failure `#unlock-error` shows "Wrong password.".
- `icons.Tools(slug, showRaw)` — encrypted page passes `showRaw=false`, so the RAW button is hidden.
- Full crypto details: [../paste/encryption.md](../paste/encryption.md).

## Paste view (Document)

- `view/document.templ` splits content on `\n` into `lines`, then renders a two-column flex layout: a right-aligned line-number **gutter** (one `<div>` per line, muted `#a2acaf`, `select-none`) and a `<pre>` with one `<div class="whitespace-pre-wrap">` per line (block-level, so lines stack and wrap independently). The whole container is `overflow-auto`, so numbers and content scroll together as one unit — no JS required.
- Line numbers come from an explicit index loop (`1..len(lines)`), **not** CSS `list-decimal`. This keeps the gutter aligned to physical lines even when long lines wrap (the old `<ul class="list-decimal">` approach drifted across browsers and was replaced). The `li::marker` rule in `globals.css` is dead and removed.
- `icons.Tools(slug, true)` header provides per-paste actions (copy + raw; raw hidden for encrypted pastes).

## Tailwind (v4)

- CSS-first configuration. All config lives in `public/assets/globals.css`:
  - `@import "tailwindcss" important;` — full framework + `important` strategy (was `important: true` in the old JS config).
  - `@source "../../view";` — points Tailwind at the `.templ` files for class detection (v4 auto-detection doesn't include `.templ`).
  - `@theme { --color-* }` — custom tokens: `primary` (#1b1e2b, bg), `secondary` (#292d3e, bg), `editor` (#d5e2e6, text), `hover` (#dda3b2, text).
- CLI is `@tailwindcss/cli` (the `tailwindcss` bin): `tailwindcss -i public/assets/globals.css -o public/assets/style.css`.
- Output `public/assets/style.css` is the **only** stylesheet referenced (base.templ); `globals.css` is compiled in, not served separately.
- Output is git-ignored; `bun run watch` during `make dev`.
- **v4 color-namespace note:** v3 allowed `textColor.primary` (#fff) and `backgroundColor.primary` (#1b1e2b) to differ. v4 unifies colors under `--color-*`, so `text-primary` on `<body>` was renamed to `text-white`.
- No `tailwind.config.js` — removed in the v4 migration.
- Layout uses fixed-height calculations (`h-[calc(100vh-7rem)]` for editor) — header/footer heights are coupled to these values.

Related: [http-api.md](http-api.md), [../infra/deployment.md](../infra/deployment.md).
