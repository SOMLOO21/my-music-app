// My Music Link : état de la Conversions API et token jamais affiché.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { afterEach, before, test } from "node:test";

const DB_FILE = "test-link-capi.db";
for (const f of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) fs.rmSync(f, { force: true });
process.env.TURSO_DATABASE_URL = `file:${DB_FILE}`;
delete process.env.TURSO_AUTH_TOKEN;
execFileSync(process.execPath, ["scripts/migrate.mjs"], { env: process.env, stdio: "ignore" });

const { sql } = await import("../src/lib/sql.ts");
const { sendCapi } = await import("../src/link/meta.ts");
const { capiFailing, recordCapi } = await import("../src/link/capi-status.ts");
const { settingsPage } = await import("../src/link/views/app.ts");

const owner = { pixel_id: "123456789", capi_token: "EAABsecret", test_event_code: null };
const send = (o = owner) => sendCapi({ META_API_VERSION: "v21.0" }, o, new Request("https://x.fr/l/a"), { eventName: "PageView", eventId: "1", sourceUrl: "https://x.fr/l/a" });
const status = () => sql.prepare("SELECT capi_ok_at, capi_error, capi_error_at FROM ml_settings WHERE user_id = 'u'").first();
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

before(async () => {
  const cols = (await sql.prepare("PRAGMA table_info(users)").all()).results.filter((c) => c.name === "id" || (c.notnull && c.dflt_value === null));
  await sql.prepare(`INSERT INTO users (${cols.map((c) => c.name)}) VALUES (${cols.map(() => "?")})`).bind(...cols.map((c) => (c.name === "id" ? "u" : `u-${c.name}`))).run();
  await sql.prepare("INSERT INTO ml_settings (user_id, pixel_id, capi_token) VALUES ('u', '123456789', 'EAABsecret')").run();
});

test("erreur de Meta : message conservé, sans le token", async () => {
  globalThis.fetch = async () => Response.json({ error: { message: "Invalid token EAABsecret" } }, { status: 400 });
  const r = await send();
  assert.equal(r.ok, false);
  assert.match(r.error, /^Invalid token/);
  assert.ok(!r.error.includes("EAABsecret"));
});

test("réponse illisible : code HTTP ; réseau coupé : Meta injoignable", async () => {
  globalThis.fetch = async () => new Response("<html>", { status: 502 });
  assert.deepEqual(await send(), { ok: false, error: "HTTP 502" });
  globalThis.fetch = async () => { throw new Error("réseau"); };
  assert.deepEqual(await send(), { ok: false, error: "Meta injoignable" });
});

test("sans token, rien n'est envoyé", async () => {
  assert.deepEqual(await send({ ...owner, capi_token: null }), { skipped: true });
});

test("l'alerte apparaît sur erreur et disparaît au succès suivant", async () => {
  await recordCapi("u", { skipped: true });
  assert.deepEqual(await status(), { capi_ok_at: null, capi_error: null, capi_error_at: null });
  await recordCapi("u", { ok: false, error: "Token expiré" });
  assert.equal(capiFailing(await status()), true);
  assert.equal((await status()).capi_error, "Token expiré");
  await recordCapi("u", { ok: true });
  assert.equal(capiFailing(await status()), false);
});

const user = { id: "u", name: "U", pseudo: "u", ...owner, capi_ok_at: null, capi_error: null, capi_error_at: null };

test("la page ne contient jamais le token, seulement ses 4 derniers caractères", () => {
  const page = String(settingsPage({ ...user, capi_token: "EAAB0123456789abWXYZ" }));
  assert.ok(!page.includes("EAAB0123456789abWXYZ") && !page.includes("EAAB0123"));
  assert.ok(page.includes("WXYZ"));
  assert.ok(!String(settingsPage({ ...user, capi_token: "court-QZJ" })).includes("QZJ"));
});

test("la page affiche l'état des envois", () => {
  assert.ok(String(settingsPage(user)).includes("Aucun envoi pour l'instant"));
  assert.ok(String(settingsPage({ ...user, capi_error: "Token <expiré>", capi_error_at: Date.UTC(2026, 11, 22, 9, 5) })).includes("Dernier envoi à Meta échoué le 22/12/2026 10:05 : Token &lt;expiré&gt;"));
  assert.ok(String(settingsPage({ ...user, capi_ok_at: Date.UTC(2026, 11, 22, 9, 5) })).includes("Dernier envoi réussi : 22/12/2026"));
});
