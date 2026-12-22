// My Music Link : la page publique transmet la pub jusqu'au clic et ne recompte pas les clics répétés.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { publicPage } from "../src/link/views/public.ts";

const link = {
  id: "1", user_id: "u", slug: "titre", title: "Titre", artist: "Artiste", artwork_url: null, accent: "#111827",
  theme: "{}", custom_links: "[]", created_at: 0,
  platforms: JSON.stringify([{ key: "spotify", url: "https://open.spotify.com/x" }, { key: "deezer", url: "https://deezer.com/x" }]),
};
const render = (o = {}) => String(publicPage(link, { pixelId: null, source: "meta_ads", appName: "MML", ...o }));
const ad = { campaign: "STREAM", adset: null, ad: "L'été & <script>", adId: "123", placement: null };
const hrefs = (page) => [...page.matchAll(/href="(\/l\/go\/[^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&").replaceAll("&#39;", "'"));

test("chaque lien transporte la pub, sans injection possible", () => {
  const page = render({ ad });
  assert.equal(hrefs(page).length, 2);
  for (const href of hrefs(page)) {
    const q = new URL(href, "https://x.fr").searchParams;
    assert.deepEqual([q.get("s"), q.get("ac"), q.get("an"), q.get("ai"), q.has("as")], ["meta_ads", "STREAM", "L'été & <script>", "123", false]);
  }
  assert.ok(!page.includes("L'été & <script>"));
});

test("sans pub, les liens restent inchangés", () => {
  assert.deepEqual(hrefs(render()), ["/l/go/titre/spotify?s=meta_ads", "/l/go/titre/deezer?s=meta_ads"]);
});

/** Exécute le script de la page avec un navigateur minimal ; renvoie les envois et une fonction de clic. */
function browser(page, storage) {
  const beacons = [], links = [], location = { search: "", href: "" };
  const anchors = hrefs(page).map((href) => ({
    dataset: { event: "Click", platform: href.match(/titre\/(\w+)/)[1] }, getAttribute: () => href,
    addEventListener: (_, fn) => links.push(() => fn({ preventDefault() {} })),
  }));
  const document = { cookie: "", visibilityState: "visible", title: "", body: { classList: { add() {}, remove() {} } }, getElementById: () => null, addEventListener() {}, querySelectorAll: (s) => (s === "a[data-event]" ? anchors : []) };
  const window = {};
  const ctx = vm.createContext({ window, document, location, navigator: { sendBeacon: (path, b) => beacons.push([path, JSON.parse(b.text)]) }, Blob: class { constructor(p) { this.text = p[0]; } }, crypto, URLSearchParams, setTimeout: (fn) => fn(), get localStorage() { if (!storage) throw new Error("bloqué"); return storage; } });
  for (const [, code] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(code, ctx);
  return { beacons, click: (i) => { links[i](); return new URL(location.href, "https://x.fr").searchParams; } };
}
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("l'ouverture envoie la pub", () => {
  const [[path, body]] = browser(render({ ad }), memory()).beacons;
  assert.equal(path, "/l/v");
  assert.deepEqual([body.slug, body.s, body.ac, body.an, body.ai], ["titre", "meta_ads", "STREAM", "L'été & <script>", "123"]);
});

test("un second clic sur la même plateforme est marqué répété, pas le premier sur une autre", () => {
  const b = browser(render(), memory());
  assert.equal(b.click(0).get("r"), null);
  assert.equal(b.click(0).get("r"), "1");
  assert.equal(b.click(1).get("r"), null);
});

test("revenir par une autre pub compte une nouvelle ouverture, la même pub non", () => {
  const storage = memory();
  const views = (o) => browser(render(o), storage).beacons.length;
  assert.deepEqual([views(), views({ ad }), views({ ad }), views({ ad: { ...ad, adId: "456" } }), views()], [1, 1, 0, 1, 0]);
});

test("sans stockage local, chaque clic redirige et compte", () => {
  const b = browser(render(), null);
  assert.ok(b.click(0).get("eid"));
  assert.equal(b.click(0).get("r"), null);
});
