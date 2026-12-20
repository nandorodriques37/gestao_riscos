import type { Fila } from './filaTarefas';
import { ROTULO_FILA } from './filaRotulos';

/**
 * "Há 12 dias no Agora": quanto tempo a tarefa aberta está na fila atual,
 * contado de `fila_desde` (o servidor grava ao criar e quando a fila muda).
 *
 * Só aparece quando passa da conta do que é normal para a fila: o Agora é a
 * semana de quem faz (7 dias já é muito), o Próximo é o que vem logo depois
 * (14). O Depois é estoque por definição — tarefa parada lá não é notícia.
 * Rotina não tem prazo nem pressa, e fica de fora.
 *
 * Nas linhas de antes da coluna, `fila_desde` é a última gravação: a conta
 * sai por baixo e nunca afirma mais tempo do que houve.
 */
export const LIMITE_PARADO: Readonly<Record<Fila, number | null>> = {
  agora: 7,
  proximo: 14,
  depois: null,
};

export interface TempoParado {
  dias: number;
  texto: string;
}

const DIA_MS = 86_400_000;

/** Dias inteiros desde o instante, pelo relógio de quem usa. */
export function diasDesde(instante: string, agora: Date = new Date()): number | null {
  const t = Date.parse(instante);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((agora.getTime() - t) / DIA_MS));
}

export function tempoParado(
  t: { fila: Fila; fila_desde?: string | null; rotina: boolean; aberta: boolean },
  agora: Date = new Date(),
): TempoParado | null {
  const limite = LIMITE_PARADO[t.fila];
  if (limite == null || !t.aberta || t.rotina || !t.fila_desde) return null;
  const dias = diasDesde(t.fila_desde, agora);
  if (dias == null || dias < limite) return null;
  return { dias, texto: `há ${dias} dias no ${ROTULO_FILA[t.fila]}` };
}
