# Suivi des pubs Meta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Voir dans Statistiques quelles pubs Meta amènent des clics Spotify, avec des chiffres fiables.

**Architecture:** Les paramètres d'URL de la pub sont lus à l'ouverture, transmis par la page aux routes `/l/v` et `/l/go`, puis stockés sur chaque ligne de `ml_events`. Un module calcule le rapport par pub et par placement, affiché dans Statistiques. L'état de la Conversions API est mémorisé dans `ml_settings`.

**Tech Stack:** Next.js 16, Hono, Turso/libsql, templates `h`, tests `node:test` (aucune dépendance ajoutée).

**Spec:** `docs/superpowers/specs/2026-12-22-suivi-pubs-design.md`

## Global Constraints

- Migrations : ajouts de colonnes seulement (base partagée Preview / Production).
- Aucun identifiant de fan stocké ; la règle des 30 min reste dans le navigateur.
- Paramètres d'URL : 120 caractères maximum, échappés à l'affichage (`h`, jamais `raw`).
- Écritures statistiques et Meta après la réponse (`later`) : la redirection au clic reste instantanée.
- Textes en français, tutoiement, style visuel actuel.
- Texte de suivi, exactement : `utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&mml_placement={{placement}}&mml_ad={{ad.id}}&mml_campaign={{campaign.id}}&mml_adset={{adset.id}}`
- Ne pas pousser sur main ni déployer sans l'accord de l'utilisateur.

## Review Focus

- Pub renommée en cours de campagne : une seule ligne, avec le dernier nom (tâche 2).
- Aperçu Meta où `{{ad.name}}` n'est pas remplacé : valeur ignorée, pas de pub nommée « {{ad.name}} » (tâche 1).
- Nom de pub avec accents, `&`, apostrophe ou `<script>` : conservé jusqu'au clic et affiché sans être exécuté (tâches 1 et 4).
- Navigateur sans stockage local : le clic redirige et compte quand même (tâche 3).
- Enregistrer les réglages sans retoucher le token : le token reste en place (tâche 5).

## Fichiers

- `migrations/0009_ml_ads.sql` : nouvelles colonnes.
- `src/link/ads.ts` : lecture, nettoyage et transport des paramètres de pub (sans base).
- `src/link/ad-report.ts` : rapport par pub, placement, pays et appareil.
- `src/link/capi-status.ts` : état de la Conversions API.
- `src/link/views/ads.ts` : blocs « Performance des pubs », « Pays et appareils », texte de suivi.
- Modifiés : `sources.ts`, `meta.ts`, `types.ts`, `app.ts`, `views/public.ts`, `views/stats.ts`, `views/app.ts`, `package.json`.
- Tests : `scripts/test-link-*.mjs`.

---

### Task 1: Reconnaître une pub

**Files:** Create `src/link/ads.ts`, `scripts/test-link-ads.mjs` ; Modify `src/link/sources.ts`, `package.json`

**Interfaces — Produces:**
- `TRACKING_TEXT: string`
- `type AdTag = { campaign: string | null; adset: string | null; ad: string | null; adId: string | null; placement: string | null }`
- `adTagFromUrl(url: URL): AdTag | null` ; null si `utm_medium` n'est pas payant ou si tous les champs sont vides
- `adTagFromFields(get: (key: string) => unknown): AdTag | null` ; clés courtes `ac`, `as`, `an`, `ai`, `ap` dans l'ordre du type
- `adTagFields(tag: AdTag | null): Record<string, string>` ; l'inverse, sans les champs vides
- `isPaidMedium(v: string | null): boolean` ; `paid`, `cpc`, `ppc`, `paid_social`, `paidsocial`, sans tenir compte de la casse
- `SOURCE_GROUPS` gagne `{ key: 'meta_other', label: 'Meta (non précisé)', color: '#8a6d3b' }` après `facebook`

- [ ] **Step 1: Ajouter le script** `"test:link"`, identique à `test:drop` avec le motif `scripts/test-link-*.mjs`.
- [ ] **Step 2: Écrire les tests**, avec `u = (q) => new URL('https://x.fr/l/a?' + q)` et `src = (q, ref, ua = '') => detectSource(u(q), ref, ua)`

```js
const full = "utm_source=ig&utm_medium=paid&utm_campaign=STREAM&utm_term=AF&utm_content=" + encodeURIComponent("L'été & <b>") + "&mml_placement=Instagram_Reels&mml_ad=123";
const tag = adTagFromUrl(u(full));
assert.deepEqual(tag, { campaign: "STREAM", adset: "AF", ad: "L'été & <b>", adId: "123", placement: "Instagram_Reels" });
assert.deepEqual(adTagFromFields((k) => adTagFields(tag)[k]), tag);
assert.equal(adTagFromUrl(u("utm_source=ig&utm_campaign=STREAM")), null);
assert.equal(adTagFromUrl(u("utm_medium=paid&utm_content={{ad.name}}&mml_ad={{ad.id}}&mml_campaign={{campaign.id}}&mml_adset={{adset.id}}")), null);
assert.equal(adTagFromUrl(u("utm_medium=paid&utm_content=" + "a".repeat(300))).ad.length, 120);
assert.equal(adTagFromFields(() => ({})), null); // valeurs non textuelles ignorées
for (const s of ["ig", "fb", "an", "msg", "th"]) assert.equal(src(`utm_source=${s}&utm_medium=paid`), "meta_ads");
assert.equal(src("utm_source=tiktok&utm_medium=paid"), "tiktok_ads");
assert.equal(src("utm_source=ig"), "instagram");
assert.equal(src("fbclid=1", "https://l.instagram.com/"), "instagram");
assert.equal(src("fbclid=1", undefined, "FBAN/FBIOS"), "facebook");
assert.equal(src("fbclid=1"), "meta_other");
assert.equal(sourceGroup("meta_other"), "meta_other");
assert.equal(sourceGroup("meta_ads"), "meta_ads");
```

- [ ] **Step 3:** `npm run test:link` → échec, module absent.
- [ ] **Step 4: Implémenter.** Nettoyage : retirer les caractères de contrôle, `trim`, ignorer toute valeur contenant `{{`, couper à 120. Dans `detectSource`, `fbclid` devient le dernier recours, après référent et user-agent.
- [ ] **Step 5:** `npm run test:link` → tout passe. Commit `Suivi pubs : reconnaissance des pubs Meta`.

### Task 2: Stocker et calculer le rapport

**Files:** Create `migrations/0009_ml_ads.sql`, `src/link/ad-report.ts`, `scripts/test-link-report.mjs`

**Interfaces — Consumes:** `sql` de `@/lib/sql`. **Produces:**
- Colonnes TEXT nullables `campaign`, `adset`, `ad`, `ad_id`, `placement` sur `ml_events` ; `capi_ok_at INTEGER`, `capi_error TEXT`, `capi_error_at INTEGER` sur `ml_settings`
- `type Perf = { views: number; clicks: number; spotify: number }`
- `type AdRow = Perf & { campaign: string; adset: string; ad: string }`
- `type AdReport = { ads: AdRow[]; placements: (Perf & { placement: string })[]; countries: { code: string; views: number; clicks: number }[]; devices: { device: string; views: number; clicks: number }[] }`
- `loadAdReport(userId: string, linkId: string | 'all', since: number): Promise<AdReport>`

- [ ] **Step 1: Écrire les tests** sur une base neuve `test-link.db`, préparée comme dans `scripts/test-drop-access.mjs` (ajouter `test-link.db*` au `.gitignore` s'il n'est pas couvert). Deux utilisateurs, un lien chacun. Cas :
  - `ad_id` « 1 » nommé « A » puis « B » plus tard, 2 vues et 1 clic Spotify → une seule ligne, `ad: "B"`, `{ views: 2, clicks: 1, spotify: 1 }` ;
  - sans `ad_id`, regroupement sur campagne + ensemble + pub ;
  - nom absent → « Sans nom » ;
  - `ads` trié par clics Spotify puis ouvertures, décroissant ;
  - un clic Deezer compte dans `clicks`, pas dans `spotify` ;
  - un événement sans aucune info de pub n'est ni dans `ads` ni dans `placements`, mais compte dans `countries` et `devices` ;
  - les événements `consent`, antérieurs à `since` ou d'un autre utilisateur sont exclus partout ;
  - `linkId` précis → uniquement ce lien.
- [ ] **Step 2:** `npm run test:link` → échec.
- [ ] **Step 3: Implémenter.** Un `ALTER TABLE … ADD COLUMN` par colonne ; regroupement final en JavaScript, dernier nom = `MAX(created_at)`.
- [ ] **Step 4:** Tests au vert. Commit `Suivi pubs : colonnes et rapport`.

### Task 3: Transmettre la pub jusqu'au clic

**Files:** Modify `src/link/app.ts` (`logEvent`, `/l/v`, `/l/go`, `/l/:slug`), `src/link/views/public.ts` ; Test `scripts/test-link-public.mjs`

**Interfaces — Consumes:** `AdTag`, `adTagFromUrl`, `adTagFromFields`, `adTagFields`. **Produces:** `PublicOpts.ad?: AdTag | null` ; `logEvent(c, linkId, type, platform, source?, ad?: AdTag | null)`

- [ ] **Step 1: Écrire le test** : `publicPage` avec un `ad` nommé `L'été & <script>` contient `an=` encodé dans chaque lien `/l/go/`, contient les champs courts dans `window.MML.ad`, et ne contient pas `L'été & <script>` tel quel. Sans `ad`, les liens restent `?s=<source>`.
- [ ] **Step 2:** `npm run test:link` → échec.
- [ ] **Step 3: Page publique.** Ajouter `adTagFields(opts.ad)` à la requête des liens et à `window.MML.ad`, que `beacon` joint à son corps.
- [ ] **Step 4: Clics répétés.** Dans le navigateur, clé `mml_k_<slug>_<plateforme>`, 30 min ; un clic répété ajoute `&r=1`. `/l/go` n'appelle pas `logEvent` si `r=1`. Les événements Meta et la redirection ne changent pas. Stockage indisponible : le clic compte.
- [ ] **Step 5: Serveur.** `/l/:slug` passe `adTagFromUrl` ; `/l/v` et `/l/go` relisent avec `adTagFromFields`. La redirection `HOME_SLUG` conserve la requête d'origine.
- [ ] **Step 6: Vérifier** : `npm run test:link`, `npx tsc --noEmit`, puis en local dans le navigateur :
  - ouvrir un lien avec les paramètres, cliquer deux fois sur Spotify → 1 vue et 1 clic, avec les 5 champs remplis en base ;
  - `curl -sI -H 'Host: haikogio.fr' 'localhost:3017/?utm_medium=paid&mml_ad=1'` → `location` garde les paramètres.
- [ ] **Step 7:** Commit `Suivi pubs : transmission jusqu'au clic`.

### Task 4: Afficher la performance des pubs

**Files:** Create `src/link/views/ads.ts`, `scripts/test-link-views.mjs` ; Modify `src/link/views/stats.ts`, `src/link/app.ts` (`/link/stats`), `src/link/views/app.ts` (page Pixel Meta)

**Interfaces — Consumes:** `AdReport`, `TRACKING_TEXT`. **Produces:** `MIN_VIEWS = 30` ; `adPerformance(r: AdReport): Safe` ; `audience(r: AdReport): Safe` ; `trackingBox(): Safe` ; `ADS_CSS: string`

- [ ] **Step 1: Écrire les tests** :
  - 100 vues, 31 clics Spotify → `31 %` ;
  - 29 vues → le taux porte la classe `early` et `title="Trop tôt pour juger : moins de 30 ouvertures"` ; 30 vues → non ;
  - un nom `<script>` est échappé ;
  - aucune pub → le bloc contient `TRACKING_TEXT` échappé et « Paramètres d'URL » ;
  - pays `FR` → `France`, `null` → `Inconnu`.
- [ ] **Step 2:** `npm run test:link` → échec.
- [ ] **Step 3: Implémenter.** Tableau campagne > ensemble > pub, colonnes Ouvertures, Clics Spotify, Tous les clics, Taux Spotify ; campagnes et ensembles triés par total de clics Spotify. Tableau placement dessous. Pays : 8 premiers, via `Intl.DisplayNames('fr')`. Placé juste après les 4 cartes de Statistiques. `trackingBox` a un bouton « Copier », et précise que modifier une pub en ligne peut la renvoyer en validation. Remplacer l'aide « Pub Meta = clic sur une pub (fbclid) » par « Pub Meta = pub avec le texte de suivi. Les données plus anciennes peuvent contenir des clics non publicitaires. »
- [ ] **Step 4: Vérifier** : tests, `tsc`, puis captures de Statistiques avec et sans données, en 1200 px et 375 px.
- [ ] **Step 5:** Commit `Suivi pubs : performance dans Statistiques`.

### Task 5: État du pixel et token masqué

**Files:** Create `src/link/capi-status.ts`, `scripts/test-link-capi.mjs` ; Modify `src/link/meta.ts`, `src/link/types.ts`, `src/link/app.ts`, `src/link/views/app.ts`, `src/link/views/stats.ts`

**Interfaces — Produces:**
- `sendCapi(...)` : `Promise<{ skipped: true } | { ok: true } | { ok: false; error: string }>` ; `error` = message de Meta sinon `HTTP <code>` ou « Meta injoignable », 300 caractères maximum, token retiré ; ne lève plus d'exception réseau
- `recordCapi(userId: string, result: Awaited<ReturnType<typeof sendCapi>>): Promise<void>`
- `type CapiStatus = { capi_ok_at: number | null; capi_error: string | null; capi_error_at: number | null }`, ajouté à `User`
- `capiFailing(s: CapiStatus): boolean` ; vrai si l'erreur est plus récente que le dernier succès
- Route `POST /link/settings/delete-token`

- [ ] **Step 1: Écrire les tests**, `fetch` remplacé par un faux :
  - réponse 400 `{ error: { message: "Invalid token EAABsecret" } }` avec ce token → `ok: false`, message sans `EAABsecret` ;
  - `fetch` qui lève → `{ ok: false, error: "Meta injoignable" }` ;
  - `recordCapi` erreur → `capiFailing` vrai ; succès ensuite → faux ; `skipped` → rien d'écrit ;
  - `settingsPage` avec un token de 20 caractères ne le contient pas, mais contient ses 4 derniers ; un token de moins de 12 caractères n'affiche aucun caractère.
- [ ] **Step 2:** `npm run test:link` → échec.
- [ ] **Step 3: Implémenter.** Succès réécrit au plus toutes les 10 min, sauf si une erreur est en cours. Les deux appels à `sendCapi` passent par `recordCapi`. Champ token vide = garder l'ancien. Changer le pixel ou le token, ou supprimer le token, remet l'état à zéro.
- [ ] **Step 4: Affichage.** Pixel Meta : « Dernier envoi réussi : <date> », « Meta refuse les événements : <message> » ou « Aucun envoi pour l'instant ». Statistiques : bandeau rouge avec lien vers Pixel Meta si `capiFailing`. Bouton « Supprimer le token » avec confirmation.
- [ ] **Step 5: Vérifier** : tests, `tsc`, `npm run lint`, `npx next build` (sans migrate). En local : enregistrer sans toucher au token → token inchangé en base ; le source de la page ne le contient pas.
- [ ] **Step 6:** Commit `Pixel Meta : état des envois et token masqué`.
