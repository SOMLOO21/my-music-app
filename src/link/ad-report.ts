// Rapport des pubs Meta (par pub et par placement), pays et appareils, pour la page Statistiques.
import { sql } from '@/lib/sql';

export type Perf = { views: number; clicks: number; spotify: number };
/** campaignKey / adsetKey : identifiant Meta, ou nom à défaut (pubs d'avant l'identifiant). */
export type AdRow = Perf & { campaign: string; adset: string; campaignKey: string; adsetKey: string; ad: string };
export type AdReport = {
  ads: AdRow[];
  placements: (Perf & { placement: string })[];
  /** code null = pays inconnu */
  countries: { code: string | null; views: number; clicks: number }[];
  devices: { device: string; views: number; clicks: number }[];
};

type Row = { campaign: string | null; adset: string | null; ad: string | null; ad_id: string | null; placement: string | null; campaign_id: string | null; adset_id: string | null; views: number; clicks: number; spotify: number; last: number };

const byPerf = (a: Perf, b: Perf) => b.spotify - a.spotify || b.views - a.views;
const name = (v: string | null) => v || 'Sans nom';

export async function loadAdReport(userId: string, linkId: string | 'all', since: number): Promise<AdReport> {
  const one = linkId !== 'all';
  const scope = `FROM ml_events e JOIN ml_links l ON l.id = e.link_id WHERE l.user_id = ? AND e.created_at >= ? AND e.type IN ('view', 'click')${one ? ' AND l.id = ?' : ''}`;
  const q = <T>(query: string) => sql.prepare(query).bind(...(one ? [userId, since, linkId] : [userId, since])).all<T>();
  const counts = `SUM(e.type = 'view') AS views, SUM(e.type = 'click') AS clicks`;
  const [rows, countries, devices] = await Promise.all([
    q<Row>(
      `SELECT e.campaign, e.adset, e.ad, e.ad_id, e.placement, e.campaign_id, e.adset_id, ${counts},
         SUM(e.type = 'click' AND e.platform = 'spotify') AS spotify, MAX(e.created_at) AS last
       ${scope} AND COALESCE(e.campaign, e.adset, e.ad, e.ad_id, e.placement, e.campaign_id, e.adset_id) IS NOT NULL
       GROUP BY e.campaign, e.adset, e.ad, e.ad_id, e.placement, e.campaign_id, e.adset_id ORDER BY last DESC`,
    ),
    q<{ code: string | null; views: number; clicks: number }>(`SELECT e.country AS code, ${counts} ${scope} GROUP BY e.country ORDER BY views DESC, clicks DESC`),
    q<{ device: string; views: number; clicks: number }>(`SELECT COALESCE(e.device, 'desktop') AS device, ${counts} ${scope} GROUP BY 1 ORDER BY views DESC, clicks DESC`),
  ]);

  // Lignes les plus récentes d'abord : la première vue pour un identifiant donne son nom actuel
  const names = new Map<string, string>();
  const latest = (kind: string, id: string | null, label: string | null) => {
    const key = id ? `id:${id}` : name(label);
    if (!names.has(kind + key)) names.set(kind + key, name(label));
    return { key, label: names.get(kind + key)! };
  };
  const ads = new Map<string, AdRow>();
  const placements = new Map<string, Perf & { placement: string }>();
  const add = (to: Perf, r: Row) => {
    to.views += Number(r.views);
    to.clicks += Number(r.clicks);
    to.spotify += Number(r.spotify);
  };
  for (const r of rows.results) {
    const key = r.ad_id ? `id:${r.ad_id}` : JSON.stringify([r.campaign, r.adset, r.ad]);
    const campaign = latest('c', r.campaign_id, r.campaign), adset = latest('s', r.adset_id, r.adset);
    if (!ads.has(key)) ads.set(key, { campaign: campaign.label, adset: adset.label, campaignKey: campaign.key, adsetKey: adset.key, ad: name(r.ad), views: 0, clicks: 0, spotify: 0 });
    add(ads.get(key)!, r);
    const place = r.placement || 'Non précisé';
    if (!placements.has(place)) placements.set(place, { placement: place, views: 0, clicks: 0, spotify: 0 });
    add(placements.get(place)!, r);
  }
  const plain = <T extends { views: number; clicks: number }>(list: T[]) => list.map((r) => ({ ...r, views: Number(r.views), clicks: Number(r.clicks) }));
  return {
    ads: [...ads.values()].sort(byPerf),
    placements: [...placements.values()].sort(byPerf),
    countries: plain(countries.results),
    devices: plain(devices.results),
  };
}
