import type { Kr } from '../types';
import { iniciativasSemKr } from './planoKr';
import { cadeiaQuebrada, type EntradaCadeia } from './portfolioMetrics';

/**
 * Recorte que não é elo partido da cadeia — não entra na conta do Painel —, mas
 * leva à lista do mesmo jeito: as iniciativas que o Plano diz que não movem KR.
 */
export const RECORTE_SEM_KR = 'iniciativa_sem_kr';

/**
 * Os ids que a chave do recorte, na URL, manda mostrar. A conta é a mesma de
 * quem escreveu o número no botão, então a lista nunca abre com outro total.
 */
export function itensDoRecorte(recorte: string, e: EntradaCadeia & { krs: Kr[] }): Set<string> {
  if (recorte === RECORTE_SEM_KR) return new Set(iniciativasSemKr(e.iniciativas, e.krs).map(i => i.id));
  return new Set(cadeiaQuebrada(e).find(l => l.chave === recorte)?.ids ?? []);
}
