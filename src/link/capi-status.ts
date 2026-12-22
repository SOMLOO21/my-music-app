// État de la Conversions API de chaque artiste : dernier envoi réussi, dernière erreur renvoyée par Meta.
import { sql } from '@/lib/sql';
import type { CapiResult } from './meta';
import type { CapiStatus } from './types';

/** Vrai si le dernier envoi connu a échoué. */
export const capiFailing = (s: CapiStatus) => Boolean(s.capi_error_at && s.capi_error_at > (s.capi_ok_at ?? 0));

export const capiDate = (ms: number) => new Date(ms).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' });
export const capiErrorText = (s: CapiStatus) => `Dernier envoi à Meta échoué le ${capiDate(s.capi_error_at!)} : ${s.capi_error}`;

/** Un succès n'est réécrit que toutes les 10 min, sauf s'il met fin à une erreur : pas d'écriture à chaque clic. */
export async function recordCapi(userId: string, result: CapiResult) {
  if ('skipped' in result) return;
  const now = Date.now();
  if (result.ok) {
    await sql
      .prepare('UPDATE ml_settings SET capi_ok_at = ? WHERE user_id = ? AND (capi_ok_at IS NULL OR capi_ok_at < ? OR capi_error_at >= capi_ok_at)')
      .bind(now, userId, now - 10 * 60_000)
      .run();
  } else {
    await sql.prepare('UPDATE ml_settings SET capi_error = ?, capi_error_at = ? WHERE user_id = ?').bind(result.error, now, userId).run();
  }
}
