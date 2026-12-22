// My Music Link : rapport par pub, placement, pays et appareil, sur une base locale neuve (npm run test:link).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { before, test } from "node:test";

const DB_FILE = "test-link.db";
for (const f of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) fs.rmSync(f, { force: true });
process.env.TURSO_DATABASE_URL = `file:${DB_FILE}`;
delete process.env.TURSO_AUTH_TOKEN;
execFileSync(process.execPath, ["scripts/migrate.mjs"], { env: process.env, stdio: "ignore" });

const { sql } = await import("../src/lib/sql.ts");
const { loadAdReport } = await import("../src/link/ad-report.ts");

const cols = (await sql.prepare("PRAGMA table_info(users)").all()).results;
async function addUser(id) {
  // Renseigne toutes les colonnes obligatoires de users, quelles qu'elles soient
  const used = cols.filter((c) => c.name === "id" || (c.notnull && c.dflt_value === null));
  await sql.prepare(`INSERT INTO users (${used.map((c) => c.name)}) VALUES (${used.map(() => "?")})`).bind(...used.map((c) => (c.name === "id" ? id : `${id}-${c.name}`))).run();
}
const addLink = (id, user) => sql.prepare("INSERT INTO ml_links (id, user_id, slug, title, artist, created_at) VALUES (?, ?, ?, 'T', 'A', 0)").bind(id, user, id).run();
const ev = (link, type, at, o = {}) =>
  sql.prepare("INSERT INTO ml_events (link_id, type, platform, country, device, created_at, campaign, adset, ad, ad_id, placement, campaign_id, adset_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(link, type, o.platform ?? null, o.country ?? null, o.device ?? "ios", at, o.campaign ?? null, o.adset ?? null, o.ad ?? null, o.adId ?? null, o.placement ?? null, o.campaignId ?? null, o.adsetId ?? null).run();

before(async () => {
  await addUser("u1"); await addUser("u2");
  await addLink("l1", "u1"); await addLink("l2", "u1"); await addLink("autre", "u2");
  const reels = { campaign: "C", adset: "E", adId: "1", placement: "Reels", country: "FR" };
  await ev("l1", "view", 100, { ...reels, ad: "A" });
  await ev("l1", "view", 200, { ...reels, ad: "B" });
  await ev("l1", "click", 201, { ...reels, ad: "B", platform: "spotify" });
  // Sans identifiant : regroupé par noms
  await ev("l1", "view", 210, { campaign: "C", adset: "E", ad: "Z" });
  await ev("l1", "view", 211, { campaign: "C", adset: "E", ad: "Z" });
  await ev("l1", "view", 212, { campaign: "C", adset: "E", ad: "Z" });
  await ev("l1", "click", 213, { campaign: "C", adset: "E", ad: "Z", platform: "deezer" });
  await ev("l2", "view", 220, { campaign: "C2" });
  await ev("l1", "view", 230, { device: "android" }); // hors pub
  await ev("l1", "consent", 240, { ...reels, ad: "B", platform: "shown" });
  await ev("l1", "view", 50, { ...reels, ad: "vieux" });
  // Campagne et ensemble renommés : la pub « arrêtée » n'a que l'ancien nom
  await addLink("l3", "u1");
  await ev("l3", "view", 10, { campaign: "Avant", adset: "Ens1", ad: "arrêtée", adId: "a1", campaignId: "9", adsetId: "8" });
  await ev("l3", "view", 20, { campaign: "Après", adset: "Ens2", ad: "active", adId: "a2", campaignId: "9", adsetId: "8" });
  await ev("autre", "view", 250, { ...reels, ad: "pirate" });
});

test("une pub renommée reste sur une seule ligne, sous son dernier nom", async () => {
  const { ads } = await loadAdReport("u1", "l1", 100);
  assert.deepEqual(ads[0], { campaign: "C", adset: "E", campaignKey: "C", adsetKey: "E", ad: "B", views: 2, clicks: 1, spotify: 1 });
});

test("sans identifiant, regroupe par noms ; Deezer compte dans les clics, pas dans Spotify", async () => {
  const { ads } = await loadAdReport("u1", "l1", 100);
  assert.equal(ads.length, 2);
  assert.deepEqual(ads[1], { campaign: "C", adset: "E", campaignKey: "C", adsetKey: "E", ad: "Z", views: 3, clicks: 1, spotify: 0 });
});

test("tous les liens de l'artiste, triés par clics Spotify puis ouvertures, nom absent = Sans nom", async () => {
  const { ads } = await loadAdReport("u1", "all", 100);
  assert.deepEqual(ads.map((a) => a.ad), ["B", "Z", "Sans nom"]);
  assert.deepEqual([ads[2].campaign, ads[2].adset], ["C2", "Sans nom"]);
});

test("campagne et ensemble renommés : toutes leurs pubs prennent le dernier nom", async () => {
  const { ads } = await loadAdReport("u1", "l3", 0);
  assert.equal(ads.length, 2);
  for (const a of ads) assert.deepEqual([a.campaign, a.adset, a.campaignKey, a.adsetKey], ["Après", "Ens2", "id:9", "id:8"]);
});

test("un lien précis exclut les autres", async () => {
  const { ads } = await loadAdReport("u1", "l2", 100);
  assert.deepEqual(ads.map((a) => a.campaign), ["C2"]);
});

test("placements : seulement le trafic des pubs", async () => {
  const { placements } = await loadAdReport("u1", "l1", 100);
  assert.deepEqual(placements, [
    { placement: "Reels", views: 2, clicks: 1, spotify: 1 },
    { placement: "Non précisé", views: 3, clicks: 1, spotify: 0 },
  ]);
});

test("pays et appareils : tout le trafic, sans les cookies, l'ancien ni les autres comptes", async () => {
  const { countries, devices } = await loadAdReport("u1", "l1", 100);
  assert.deepEqual(countries, [{ code: null, views: 4, clicks: 1 }, { code: "FR", views: 2, clicks: 1 }]);
  assert.deepEqual(devices, [{ device: "ios", views: 5, clicks: 2 }, { device: "android", views: 1, clicks: 0 }]);
});
