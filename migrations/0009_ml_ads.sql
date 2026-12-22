-- Suivi des pubs Meta : campagne, ensemble, pub (nom + identifiant) et placement de chaque ouverture / clic.
ALTER TABLE ml_events ADD COLUMN campaign TEXT;
ALTER TABLE ml_events ADD COLUMN adset TEXT;
ALTER TABLE ml_events ADD COLUMN ad TEXT;
ALTER TABLE ml_events ADD COLUMN ad_id TEXT;
ALTER TABLE ml_events ADD COLUMN placement TEXT;
ALTER TABLE ml_events ADD COLUMN campaign_id TEXT;
ALTER TABLE ml_events ADD COLUMN adset_id TEXT;
-- État de la Conversions API : dernier envoi réussi et dernière erreur renvoyée par Meta.
ALTER TABLE ml_settings ADD COLUMN capi_ok_at INTEGER;
ALTER TABLE ml_settings ADD COLUMN capi_error TEXT;
ALTER TABLE ml_settings ADD COLUMN capi_error_at INTEGER;
