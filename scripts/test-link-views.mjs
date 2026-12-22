// My Music Link : affichage de la performance des pubs, des pays et des appareils.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TRACKING_TEXT } from "../src/link/ads.ts";
import { esc } from "../src/link/html.ts";
import { adPerformance, audience } from "../src/link/views/ads.ts";

const empty = { ads: [], placements: [], countries: [], devices: [] };
const row = (o) => { const r = { campaign: "C", adset: "E", ad: "P", views: 100, clicks: 40, spotify: 31, ...o }; return { campaignKey: r.campaign, adsetKey: r.adset, ...r }; };
const perf = (...ads) => String(adPerformance({ ...empty, ads }));

test("taux = clics Spotify / ouvertures", () => assert.match(perf(row()), /31 %/));

test("moins de 30 ouvertures : taux grisé", () => {
  const early = 'title="Trop tôt pour juger : moins de 30 ouvertures"';
  assert.ok(perf(row({ views: 29 })).includes(early));
  assert.match(perf(row({ views: 29 })), /class="early"/);
  assert.ok(!perf(row({ views: 30 })).includes(early));
});

test("les noms de pubs sont échappés", () => {
  const page = perf(row({ ad: "<script>x</script>", campaign: "<b>C" }));
  assert.ok(!page.includes("<script>x") && !page.includes("<b>C"));
  assert.ok(page.includes("&lt;script&gt;x"));
});

test("campagnes triées par clics Spotify, avec leur total", () => {
  const page = perf(row({ campaign: "Petite", spotify: 9, ad: "a" }), row({ campaign: "Grande", spotify: 8, ad: "b" }), row({ campaign: "Grande", spotify: 7, ad: "c" }));
  assert.ok(page.indexOf("Grande") < page.indexOf("Petite"));
  assert.match(page, /Grande[\s\S]*?200[\s\S]*?15[\s\S]*?80/);
});

test("deux campagnes différentes du même nom restent séparées", () => {
  const page = perf(row({ campaignKey: "id:1" }), row({ campaignKey: "id:2" }));
  assert.equal(page.split('class="lv1"').length - 1, 2);
});

test("aucune pub : explique où coller le texte de suivi", () => {
  const page = perf();
  assert.ok(page.includes(esc(TRACKING_TEXT)));
  assert.ok(page.includes("Paramètres d'URL"));
});

test("placements lisibles", () => {
  const page = String(adPerformance({ ...empty, ads: [row()], placements: [{ placement: "Instagram_Reels", views: 100, clicks: 40, spotify: 31 }] }));
  assert.ok(page.includes("Instagram Reels"));
});

test("pays en français, 8 au maximum, appareils nommés", () => {
  const codes = ["FR", null, "BE", "CH", "CA", "ES", "IT", "DE", "US"];
  const page = String(audience({ ...empty, countries: codes.map((code) => ({ code, views: 1, clicks: 0 })), devices: [{ device: "ios", views: 9, clicks: 0 }] }));
  for (const s of ["France", "Inconnu", "Allemagne", "iPhone"]) assert.ok(page.includes(s), s);
  assert.ok(!page.includes("États-Unis"));
});
