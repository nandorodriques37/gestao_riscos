import type { Kr } from '../types';
import { estaAberta } from './filaTarefas';
import { iniciativasSemKr } from './planoKr';
import { cadeiaQuebrada, iniciativaAtiva, type EntradaCadeia } from './portfolioMetrics';

/**
 * Recorte que não é elo partido da cadeia — não entra na conta do Painel —, mas
 * leva à lista do mesmo jeito: as iniciativas que o Plano diz que não movem KR.
 */
export const RECORTE_SEM_KR = 'iniciativa_sem_kr';

/** Os números da aba Pessoas: cada um leva às linhas que contou. */
export function recorteDaPessoa(aba: 'iniciativas' | 'tarefas', pessoaId: string): string {
  return `${aba}_de:${pessoaId}`;
}
export function pessoaDoRecorte(recorte: string): { aba: 'iniciativas' | 'tarefas'; id: string } | null {
  const partes = /^(iniciativas|tarefas)_de:(.+)$/.exec(recorte);
  return partes && { aba: partes[1] as 'iniciativas' | 'tarefas', id: partes[2] };
}

/**
 * Os ids que a chave do recorte, na URL, manda mostrar. A conta é a mesma de
 * quem escreveu o número no botão, então a lista nunca abre com outro total.
 */
export function itensDoRecorte(recorte: string, e: EntradaCadeia & { krs: Kr[] }): Set<string> {
  if (recorte === RECORTE_SEM_KR) return new Set(iniciativasSemKr(e.iniciativas, e.krs).map(i => i.id));
  const pessoa = pessoaDoRecorte(recorte);
  if (pessoa) {
    const itens = pessoa.aba === 'iniciativas' ? e.iniciativas.filter(iniciativaAtiva) : e.trabalho.filter(estaAberta);
    return new Set(itens.filter(x => x.dono_id === pessoa.id).map(x => x.id));
  }
  return new Set(cadeiaQuebrada(e).find(l => l.chave === recorte)?.ids ?? []);
}
