// Fila de execução das tarefas: Agora · Próximo · Depois.
//
// Substitui a nota GUT (G × U × T). A GUT máxima, 125, era a nota mais comum e
// parou de separar uma tarefa da outra. A fila diz o que fazer primeiro e o
// limite de 3 no Agora por pessoa obriga a escolher.
//
// Funções puras, como o resto de `lib/`: não conhecem rótulo, cor nem aba.
import type { StoredTask } from '../types';
import { normTaskStatus } from './taskCalculations';
import { scoreTier } from './calculations';
import { nomeCurto } from './nomes';

export type Fila = 'agora' | 'proximo' | 'depois';

export const FILAS: readonly Fila[] = ['agora', 'proximo', 'depois'];

/** Vagas do Agora por pessoa. O servidor recusa a quarta (422). */
export const LIMITE_AGORA = 3;

/** Dias à frente em que um prazo já conta como "vence logo". */
export const JANELA_VENCE_DIAS = 7;

export type SinalFila = 'atrasada' | 'vence_7d' | 'risco_critico';

export function ehFila(v: unknown): v is Fila {
  return v === 'agora' || v === 'proximo' || v === 'depois';
}

type TarefaDaFila = Pick<StoredTask, 'status' | 'prazo' | 'triagem' | 'risco_id' | 'dono_id'> & {
  fila?: Fila | null;
};

/** Trabalho ainda por fazer. Concluída e cancelada saem da fila. */
export function estaAberta(t: Pick<StoredTask, 'status'>): boolean {
  const s = normTaskStatus(t.status);
  return s !== 'Concluída' && s !== 'Cancelada';
}

export function somaDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Os três sinais que o sistema já sabe, sem ninguém preencher nada:
 *  - atrasada: prazo vencido e trabalho aberto (rotina nunca atrasa);
 *  - vence em 7 dias: prazo entre hoje e hoje + 7;
 *  - mitiga risco crítico: vinculada a risco com criticidade acima de 14.
 *
 * `scoreDoRisco` devolve P × I do risco, ou null quando não há nota.
 */
export function sinaisDaTarefa(
  t: TarefaDaFila,
  scoreDoRisco: (riscoId: string) => number | null,
  hoje: string,
): SinalFila[] {
  if (!estaAberta(t)) return [];
  const sinais: SinalFila[] = [];
  const comPrazo = t.triagem !== 'rotina' && !!t.prazo;
  if (comPrazo && t.prazo! < hoje) sinais.push('atrasada');
  else if (comPrazo && t.prazo! <= somaDias(hoje, JANELA_VENCE_DIAS)) sinais.push('vence_7d');
  if (t.risco_id && scoreTier(scoreDoRisco(t.risco_id)) === 'critico') sinais.push('risco_critico');
  return sinais;
}

/** Quantas tarefas abertas a pessoa já tem no Agora. */
export function contagemNoAgora(
  tarefas: readonly TarefaDaFila[], donoId: string, exceto?: unknown,
): number {
  return tarefas.filter(t => (
    t !== exceto && t.dono_id === donoId && t.fila === 'agora' && estaAberta(t)
  )).length;
}

export function vagasNoAgora(tarefas: readonly TarefaDaFila[], donoId: string): number {
  return Math.max(0, LIMITE_AGORA - contagemNoAgora(tarefas, donoId));
}

/** Quem passou das vagas do Agora, no quadro todo. */
export interface AcimaDoLimite { id: string; nome: string; n: number }

export function acimaDoLimite(
  tarefas: readonly TarefaDaFila[], pessoas: readonly { id: string; nome: string }[],
): AcimaDoLimite[] {
  const nomes = pessoas.map(p => p.nome);
  return pessoas
    .map(p => ({ id: p.id, nome: nomeCurto(p.nome, nomes), n: contagemNoAgora(tarefas, p.id) }))
    .filter(p => p.n > LIMITE_AGORA)
    .sort((a, b) => b.n - a.n);
}

/**
 * Pode ir para o Agora? Sem dono, não: a vaga é da pessoa, e tarefa sem dono
 * não entra na fila de ninguém.
 */
export function podeIrParaAgora(
  tarefas: readonly TarefaDaFila[], donoId: string | null, exceto?: unknown,
): { ok: true } | { ok: false; motivo: 'sem_dono' | 'limite' } {
  if (!donoId) return { ok: false, motivo: 'sem_dono' };
  if (contagemNoAgora(tarefas, donoId, exceto) >= LIMITE_AGORA) return { ok: false, motivo: 'limite' };
  return { ok: true };
}

const PESO: Record<SinalFila, number> = { atrasada: 4, vence_7d: 2, risco_critico: 1 };

/** Peso para ordenar dentro da faixa: mais sinais e sinais mais graves primeiro. */
export function pesoDeSinais(sinais: readonly SinalFila[]): number {
  return sinais.reduce((s, x) => s + PESO[x], 0);
}

/**
 * Faixa inicial sugerida para quem ainda não escolheu. Só SUGERE: quem decide é
 * o dono. Com sinal vai para o Próximo; Agora é sempre escolha, por causa do
 * limite de 3.
 */
export function filaSugerida(sinais: readonly SinalFila[]): Fila {
  return sinais.length > 0 ? 'proximo' : 'depois';
}

/** Agrupa por faixa, na ordem Agora · Próximo · Depois, só tarefas abertas. */
export function agruparPorFila<T extends TarefaDaFila>(tarefas: readonly T[]): Record<Fila, T[]> {
  const out: Record<Fila, T[]> = { agora: [], proximo: [], depois: [] };
  for (const t of tarefas) {
    if (!estaAberta(t)) continue;
    out[ehFila(t.fila) ? t.fila : 'depois'].push(t);
  }
  return out;
}
