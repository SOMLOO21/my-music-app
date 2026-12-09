-- Noms de domaine personnels de smart links (ex. haikogio.fr/<titre>), réservés à un seul compte.
CREATE TABLE IF NOT EXISTS ml_domains (
  host TEXT PRIMARY KEY,      -- sans « www. »
  user_id TEXT NOT NULL
);
-- haikogio.fr : uniquement pour le compte de Haiko (propriétaire du lien haiko-tracer-op).
INSERT OR IGNORE INTO ml_domains (host, user_id) SELECT 'haikogio.fr', user_id FROM ml_links WHERE slug = 'haiko-tracer-op';
