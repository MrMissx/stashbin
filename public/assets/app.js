// StashBin client script. Crypto helpers are exposed on globalThis.StashBin for tests.
const SB_PREFIX = "sb1.";
const SB_ITERATIONS = 600000;
const SB_SALT_LEN = 16;
const SB_IV_LEN = 12;
const SB_MIN_PASSWORD = 4;

function b64uEncode(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64uDecode(str) {
  if (!/^[A-Za-z0-9_-]+$/.test(str)) throw new Error("invalid payload");
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sbDeriveKey(password, salt) {
  return crypto.subtle
    .importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"])
    .then((base) =>
      crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations: SB_ITERATIONS, hash: "SHA-256" },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
      )
    );
}

async function encryptText(plain, password) {
  const salt = crypto.getRandomValues(new Uint8Array(SB_SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(SB_IV_LEN));
  const key = await sbDeriveKey(password, salt);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain))
  );
  const out = new Uint8Array(SB_SALT_LEN + SB_IV_LEN + ct.length);
  out.set(salt, 0);
  out.set(iv, SB_SALT_LEN);
  out.set(ct, SB_SALT_LEN + SB_IV_LEN);
  return SB_PREFIX + b64uEncode(out);
}

async function decryptText(payload, password) {
  if (typeof payload !== "string" || !payload.startsWith(SB_PREFIX)) {
    throw new Error("invalid payload");
  }
  const raw = b64uDecode(payload.slice(SB_PREFIX.length));
  if (raw.length < SB_SALT_LEN + SB_IV_LEN + 16) throw new Error("invalid payload");
  const salt = raw.slice(0, SB_SALT_LEN);
  const iv = raw.slice(SB_SALT_LEN, SB_SALT_LEN + SB_IV_LEN);
  const ct = raw.slice(SB_SALT_LEN + SB_IV_LEN);
  const key = await sbDeriveKey(password, salt);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return new TextDecoder().decode(pt);
}

globalThis.StashBin = { encryptText, decryptText };

if (typeof document !== "undefined") {
  function sbShowError(msg) {
    const el = document.getElementById("save-error");
    if (el) el.textContent = msg;
    else alert(msg);
  }

  async function savePaste() {
    const editor = document.getElementById("editor");
    if (!editor) return;
    const pwEl = document.getElementById("paste-password");
    const password = pwEl ? pwEl.value : "";
    sbShowError("");
    if (!editor.value) return sbShowError("Nothing to save.");
    if (password && password.length < SB_MIN_PASSWORD) {
      return sbShowError("Password must be at least " + SB_MIN_PASSWORD + " characters.");
    }
    const btn = document.querySelector("#editor-form button[aria-label='Save paste']");
    if (btn) btn.disabled = true;
    try {
      let content = editor.value;
      let encrypted = false;
      if (password) {
        content = await encryptText(editor.value, password);
        encrypted = true;
      }
      const res = await fetch("/api/document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, encrypted }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.message || "Failed to save.");
      location.href = "/" + data.data.key;
    } catch (err) {
      sbShowError(err.message || "Failed to save.");
      if (btn) btn.disabled = false;
    }
  }

  function sbRenderDocument(text) {
    const lines = text.split("\n");
    const gutter = document.createElement("div");
    gutter.className = "select-none text-right pl-2 pr-4 py-2 text-[#a2acaf]";
    const pre = document.createElement("pre");
    pre.className = "flex-1 px-4 py-2";
    for (let i = 0; i < lines.length; i++) {
      const num = document.createElement("div");
      num.textContent = String(i + 1);
      gutter.appendChild(num);
      const line = document.createElement("div");
      line.className = "whitespace-pre-wrap";
      line.textContent = lines[i];
      pre.appendChild(line);
    }
    const view = document.getElementById("document-view");
    view.replaceChildren(gutter, pre);
    view.hidden = false;
    const lockView = document.getElementById("unlock-view");
    if (lockView) lockView.remove();
  }

  async function unlockPaste() {
    const form = document.getElementById("unlock-form");
    const slug = form.dataset.slug;
    const pwEl = document.getElementById("unlock-password");
    const errEl = document.getElementById("unlock-error");
    const btn = document.getElementById("unlock-button");
    errEl.textContent = "";
    btn.disabled = true;
    btn.textContent = "Unlocking…";
    try {
      const res = await fetch("/api/document?key=" + encodeURIComponent(slug));
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error("Document not found.");
      const text = await decryptText(data.data.content, pwEl.value);
      sbRenderDocument(text);
    } catch (err) {
      errEl.textContent =
        err.message === "Document not found." ? "Document not found." : "Wrong password.";
      btn.disabled = false;
      btn.textContent = "Unlock";
    }
  }

  globalThis.savePaste = savePaste;
  globalThis.unlockPaste = unlockPaste;

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && document.getElementById("editor")) {
      e.preventDefault();
      savePaste();
    }
  });
}
