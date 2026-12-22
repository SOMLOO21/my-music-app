// Suivi des pubs Meta : lit les paramètres d'URL de la pub et les transporte jusqu'au clic.

/** À coller dans « Paramètres d'URL » de chaque pub : Meta remplace les {{…}} tout seul. */
export const TRACKING_TEXT =
  'utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&mml_placement={{placement}}&mml_ad={{ad.id}}&mml_campaign={{campaign.id}}&mml_adset={{adset.id}}';

export type AdTag = { campaign: string | null; adset: string | null; ad: string | null; adId: string | null; placement: string | null; campaignId: string | null; adsetId: string | null };

// Champ → [paramètre de l'URL de la pub, clé courte utilisée entre la page et le serveur]
const FIELDS: Record<keyof AdTag, [string, string]> = {
  campaign: ['utm_campaign', 'ac'],
  adset: ['utm_term', 'as'],
  ad: ['utm_content', 'an'],
  adId: ['mml_ad', 'ai'],
  placement: ['mml_placement', 'ap'],
  campaignId: ['mml_campaign', 'aci'],
  adsetId: ['mml_adset', 'asi'],
};
const KEYS = Object.keys(FIELDS) as (keyof AdTag)[];

export const isPaidMedium = (v: string | null) => /^(paid|cpc|ppc|paid_?social)$/i.test((v || '').trim());

/** Valeur venue de l'extérieur : texte seulement, sans caractères de contrôle ni {{…}} non remplacé, 120 caractères max. */
function clean(v: unknown): string | null {
  if (typeof v !== 'string' || v.includes('{{')) return null;
  return [...v.replace(/\p{Cc}/gu, '').trim()].slice(0, 120).join('') || null;
}

function build(get: (key: keyof AdTag) => unknown): AdTag | null {
  const tag = Object.fromEntries(KEYS.map((k) => [k, clean(get(k))])) as AdTag;
  return KEYS.some((k) => tag[k]) ? tag : null;
}

export function adTagFromUrl(url: URL): AdTag | null {
  if (!isPaidMedium(url.searchParams.get('utm_medium'))) return null;
  return build((k) => url.searchParams.get(FIELDS[k][0]));
}

export const adTagFromFields = (get: (key: string) => unknown) => build((k) => get(FIELDS[k][1]));

export function adTagFields(tag: AdTag | null): Record<string, string> {
  return tag ? Object.fromEntries(KEYS.flatMap((k) => (tag[k] ? [[FIELDS[k][1], tag[k]]] : []))) : {};
}
