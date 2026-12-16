import test from "node:test";
import assert from "node:assert/strict";
import "../public/assets/app.js";

const { encryptText, decryptText } = globalThis.StashBin;

test("encrypt/decrypt roundtrip with unicode", async () => {
  const plain = "halo 👋\nline 2\n";
  const payload = await encryptText(plain, "correct horse");
  assert.ok(payload.startsWith("sb1."));
  assert.ok(!payload.includes("halo"));
  assert.equal(await decryptText(payload, "correct horse"), plain);
});

test("random salt/iv makes identical input produce different payloads", async () => {
  const a = await encryptText("same", "password123");
  const b = await encryptText("same", "password123");
  assert.notEqual(a, b);
  assert.equal(await decryptText(a, "password123"), "same");
  assert.equal(await decryptText(b, "password123"), "same");
});

test("wrong password rejects", async () => {
  const payload = await encryptText("secret", "password123");
  await assert.rejects(() => decryptText(payload, "wrongpass"));
});

test("malformed payload rejects", async () => {
  await assert.rejects(() => decryptText("not a payload", "password123"));
  await assert.rejects(() => decryptText("sb1.!!!", "password123"));
});
