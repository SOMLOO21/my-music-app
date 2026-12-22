// My Music Link : reconnaissance des pubs Meta dans l'adresse (npm run test:link).
import assert from "node:assert/strict";
import { test } from "node:test";
import { TRACKING_TEXT, adTagFields, adTagFromFields, adTagFromUrl } from "../src/link/ads.ts";
import { detectSource, sourceGroup } from "../src/link/sources.ts";

const u = (q) => new URL("https://x.fr/l/a?" + q);
const src = (q, ref, ua = "") => detectSource(u(q), ref, ua);

test("lit campagne, ensemble, pub, identifiant et placement, et les conserve jusqu'au clic", () => {
  const tag = adTagFromUrl(u("utm_source=ig&utm_medium=paid&utm_campaign=STREAM&utm_term=AF&utm_content=" + encodeURIComponent("L'été & <b>") + "&mml_placement=Instagram_Reels&mml_ad=123&mml_campaign=11&mml_adset=12"));
  assert.deepEqual(tag, { campaign: "STREAM", adset: "AF", ad: "L'été & <b>", adId: "123", placement: "Instagram_Reels", campaignId: "11", adsetId: "12" });
  const fields = adTagFields(tag);
  assert.deepEqual(adTagFromFields((k) => fields[k]), tag);
  assert.deepEqual(adTagFields(null), {});
});

test("un lien non payant n'est pas une pub", () => {
  assert.equal(adTagFromUrl(u("utm_source=ig&utm_campaign=STREAM")), null);
  assert.ok(adTagFromUrl(u("utm_medium=CPC&utm_campaign=STREAM")));
});

test("ignore les paramètres Meta non remplacés", () => {
  assert.equal(adTagFromUrl(u("utm_medium=paid&utm_content={{ad.name}}&mml_ad={{ad.id}}")), null);
});

test("limite la longueur et ignore les valeurs non textuelles", () => {
  assert.equal(adTagFromUrl(u("utm_medium=paid&utm_content=" + "a".repeat(300))).ad.length, 120);
  assert.equal(adTagFromFields(() => ({})), null);
  // un emoji à la limite n'est jamais coupé en deux (sinon encodeURIComponent plante)
  assert.doesNotThrow(() => encodeURIComponent(adTagFromFields((k) => k === "an" ? "a".repeat(119) + "🎶🎶" : null).ad));
  assert.equal(adTagFromUrl(u("utm_medium=paid&utm_content=%00%0A%20")), null);
});

test("Pub Meta = trafic marqué payant", () => {
  for (const s of ["ig", "fb", "an", "msg", "th"]) assert.equal(src(`utm_source=${s}&utm_medium=paid`), "meta_ads", s);
  assert.equal(src("utm_source=tiktok&utm_medium=paid"), "tiktok_ads");
  assert.equal(src("utm_source=ig"), "instagram");
});

test("fbclid seul est classé par origine, sinon Meta non précisé", () => {
  assert.equal(src("fbclid=1", "https://l.instagram.com/"), "instagram");
  assert.equal(src("fbclid=1", undefined, "FBAN/FBIOS"), "facebook");
  assert.equal(src("fbclid=1"), "meta_other");
  assert.equal(sourceGroup("meta_other"), "meta_other");
  assert.equal(sourceGroup("meta_ads"), "meta_ads");
});

test("texte de suivi exact", () => {
  assert.equal(TRACKING_TEXT, "utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&mml_placement={{placement}}&mml_ad={{ad.id}}&mml_campaign={{campaign.id}}&mml_adset={{adset.id}}");
});

test("une source personnalisée est nettoyée, un texte non remplacé est ignoré", () => {
  assert.equal(src("utm_source=Story%20d%C3%A9cembre"), "story-decembre");
  assert.equal(src("utm_source={{site_source_name}}&utm_medium=paid"), "direct");
  assert.equal(src("utm_source=%20"), "direct");
});
