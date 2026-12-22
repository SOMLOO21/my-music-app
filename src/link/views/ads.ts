import { h, type Safe } from '../html';
import { TRACKING_TEXT } from '../ads';
import type { AdReport, AdRow, Perf } from '../ad-report';

/** En dessous, le taux est affiché grisé : trop peu d'ouvertures pour conclure. */
export const MIN_VIEWS = 30;

const fmt = (n: number) => n.toLocaleString('fr-FR');

export const ADS_CSS = `
.ads-table{width:100%;border-collapse:collapse;font-size:14px}
.ads-table th{font-size:12px;font-weight:600;color:var(--muted);text-align:right;padding:0 8px 10px;white-space:nowrap}
.ads-table td{padding:9px 8px;border-top:1px solid #f1f5f9;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ads-table th:first-child,.ads-table td:first-child{text-align:left;padding-left:0;white-space:normal;min-width:180px;overflow-wrap:anywhere}
.ads-table .lv1 td{font-weight:700}.ads-table .lv2 td{color:#475569;font-weight:600}
.ads-table .lv2 td:first-child{padding-left:16px}.ads-table .lv3 td:first-child{padding-left:32px}
.ads-table .early{color:#94a3b8;font-weight:500;cursor:help}
.track{display:flex;gap:10px;align-items:flex-start;margin-top:12px}
.track textarea{height:92px;padding:10px 12px;font:12px ui-monospace,Menlo,monospace;resize:vertical;flex:1;min-width:0}
.track-steps{margin:10px 0 0;padding-left:18px;font-size:14px;line-height:1.6}
details.track-more{margin-top:18px;font-size:14px}details.track-more summary{cursor:pointer;font-weight:600}
@media (max-width:560px){.track{flex-direction:column}.track textarea{width:100%;flex:none}}
`;

function cells(p: Perf): Safe {
  const pct = p.views ? `${(Math.round((p.spotify / p.views) * 1000) / 10).toLocaleString('fr-FR')} %` : '—';
  const rate = p.views < MIN_VIEWS ? h`<span class="early" title="${`Trop tôt pour juger : moins de ${MIN_VIEWS} ouvertures`}">${pct}</span>` : pct;
  return h`<td>${fmt(p.views)}</td><td>${fmt(p.spotify)}</td><td>${fmt(p.clicks)}</td><td>${rate}</td>`;
}

const heads = (first: string) => h`<tr><th>${first}</th><th>Ouvertures</th><th>Clics Spotify</th><th>Tous les clics</th><th>Taux Spotify</th></tr>`;

/** Regroupe par campagne ou ensemble, avec le total, trié par clics Spotify puis ouvertures. */
function group(rows: AdRow[], key: 'campaign' | 'adset') {
  const groups = new Map<string, Perf & { name: string; rows: AdRow[] }>();
  for (const r of rows) {
    const id = r[`${key}Key`];
    const g = groups.get(id) ?? { name: r[key], rows: [], views: 0, clicks: 0, spotify: 0 };
    g.rows.push(r);
    g.views += r.views;
    g.clicks += r.clicks;
    g.spotify += r.spotify;
    groups.set(id, g);
  }
  return [...groups.values()].sort((a, b) => b.spotify - a.spotify || b.views - a.views);
}

/** Texte de suivi à copier dans les pubs Meta. */
export function trackingBox(): Safe {
  return h`<ol class="track-steps">
      <li>Dans le Gestionnaire de publicités, ouvre ta pub puis la partie « Suivi ».</li>
      <li>Colle ce texte dans « Paramètres d'URL ». Il est le même pour toutes tes pubs : Meta remplit les noms tout seul.</li>
    </ol>
    <div class="track"><textarea readonly aria-label="Texte de suivi">${TRACKING_TEXT}</textarea>
      <button type="button" class="btn ghost" onclick="var b=this,t=b.previousElementSibling;t.select();(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).catch(function(){document.execCommand('copy')}).then(function(){b.textContent='Copié ✓';setTimeout(function(){b.textContent='Copier'},1500)})">Copier</button></div>
    <p class="hint">Modifier une pub déjà en ligne peut la renvoyer en validation chez Meta : commence par tes nouvelles pubs.</p>`;
}

export function adPerformance(r: AdReport): Safe {
  if (!r.ads.length) {
    return h`<div class="card panel" style="margin-top:16px"><h2>Performance des pubs</h2>
      <p class="muted small" style="margin:6px 0 0">Aucune pub suivie sur cette période. Pour voir quelle pub amène des clics Spotify :</p>${trackingBox()}</div>`;
  }
  return h`<div class="card panel" style="margin-top:16px"><h2>Performance des pubs</h2>
    <div class="scroll"><table class="ads-table">${heads('Campagne › ensemble › pub')}
      ${group(r.ads, 'campaign').map(
        (c) => h`<tr class="lv1"><td>${c.name}</td>${cells(c)}</tr>
        ${group(c.rows, 'adset').map(
          (s) => h`<tr class="lv2"><td>${s.name}</td>${cells(s)}</tr>
          ${s.rows.map((a) => h`<tr class="lv3"><td>${a.ad}</td>${cells(a)}</tr>`)}`,
        )}`,
      )}</table></div>
    ${r.placements.length
      ? h`<h2 style="margin:24px 0 10px;font-size:15px">Par placement</h2><div class="scroll"><table class="ads-table">${heads('Placement')}
      ${r.placements.map((p) => h`<tr><td>${p.placement.replaceAll('_', ' ')}</td>${cells(p)}</tr>`)}</table></div>`
      : ''}
    <p class="hint">Taux Spotify = clics Spotify ÷ ouvertures. Grisé sous ${MIN_VIEWS} ouvertures : trop tôt pour juger.</p>
    <details class="track-more"><summary>Texte de suivi à coller dans tes pubs</summary>${trackingBox()}</details></div>`;
}

const DEVICES: Record<string, string> = { ios: 'iPhone / iPad', android: 'Android', desktop: 'Ordinateur' };
const regions = new Intl.DisplayNames('fr', { type: 'region' });
function country(code: string | null) {
  try {
    return code ? (regions.of(code) ?? code) : 'Inconnu';
  } catch {
    return code!;
  }
}

/** Pays et appareils de tous les visiteurs, pubs ou non. */
export function audience(r: AdReport): Safe {
  const table = (title: string, rows: { label: string; views: number; clicks: number }[]) => h`<div class="card panel"><h2>${title}</h2>
    ${rows.length
      ? h`<table class="leg"><tr><th></th><th>Ouvertures</th><th>Clics</th></tr>${rows.map((x) => h`<tr><td>${x.label}</td><td><b>${fmt(x.views)}</b></td><td>${fmt(x.clicks)}</td></tr>`)}</table>`
      : h`<p class="muted small">Pas encore de données.</p>`}</div>`;
  return h`<div class="pies">${table('Pays', r.countries.slice(0, 8).map((c) => ({ ...c, label: country(c.code) })))}${table('Appareils', r.devices.map((d) => ({ ...d, label: DEVICES[d.device] ?? d.device })))}</div>`;
}
