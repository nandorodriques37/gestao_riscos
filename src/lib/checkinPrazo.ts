import type { EnrichedTaskRow } from './taskRows';
import { aberta } from './agrupamentoDono';
import { compararNaFaixa } from './agrupamentoFila';
import { rotuloAtraso } from './filaRotulos';
import { hojeISO } from './portfolioMetrics';

/**
 * Check-in semanal de prazo: o roteiro por dono das tarefas que pedem uma
 * decisão sobre a data — as atrasadas e, no Agora e no Próximo, as sem prazo —, uma por vez: novo prazo,
 * ou resolver (concluir, passar para, manter).
 *
 * Depois ainda não tem compromisso de data: sem prazo ali não se cobra. A que já
 * tem data e venceu entra em qualquer fila.
 *
 * Rotina fica fora: não tem prazo e nunca atrasa. Atrasadas primeiro, da que
 * venceu há mais tempo; depois as sem prazo, na ordem da faixa.
 */
export function pendentesDoCheckin(rows: readonly EnrichedTaskRow[], donoId: string): EnrichedTaskRow[] {
  const minhas = rows.filter(r => (
    r.task.dono_id === donoId && aberta(r) && r.task.triagem !== 'rotina'
    && (r.atrasada || (!r.task.prazo && r.fila !== 'depois'))
  ));
  const atrasadas = minhas.filter(r => r.atrasada)
    .sort((a, b) => (a.task.prazo! < b.task.prazo! ? -1 : a.task.prazo! > b.task.prazo! ? 1 : 0));
  const semPrazo = minhas.filter(r => !r.atrasada).sort(compararNaFaixa);
  return [...atrasadas, ...semPrazo];
}

/**
 * "+1 semana" e "+2 semanas" contam de HOJE, não do prazo vencido: a tarefa
 * que venceu há um mês, empurrada uma semana a partir da data velha,
 * continuaria atrasada. Sem motivo — tarefa não tem esse campo (decisão do
 * plano da Fase 3).
 */
export function prazoEmSemanas(semanas: 1 | 2, hoje: Date = new Date()): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  d.setDate(d.getDate() + 7 * semanas);
  return hojeISO(d);
}

/** "venceu há 9 dias", "venceu ontem" ou "sem prazo". */
export function situacaoDoPrazo(row: EnrichedTaskRow, hoje: string = hojeISO()): string {
  const prazo = row.task.prazo;
  if (!prazo) return 'sem prazo';
  const dias = Math.round((Date.parse(hoje) - Date.parse(prazo)) / 86_400_000);
  if (dias <= 0) return 'no prazo';
  return rotuloAtraso(dias);
}

/** Último check-in por pessoa, no navegador de quem conduz. */
const CHAVE = 'riskMatrix.tasks.checkin.v1';

export function ultimoCheckin(donoId: string): string | null {
  try {
    const mapa = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Record<string, string>;
    return typeof mapa[donoId] === 'string' ? mapa[donoId] : null;
  } catch {
    return null;
  }
}

export function registrarCheckin(donoId: string, dia: string = hojeISO()): void {
  try {
    const mapa = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Record<string, string>;
    mapa[donoId] = dia;
    localStorage.setItem(CHAVE, JSON.stringify(mapa));
  } catch {
    // sem armazenamento: o check-in só não fica lembrado
  }
}

/** Semanal: passou de 7 dias (ou nunca houve), o botão chama atenção. */
export function checkinVencido(ultimo: string | null, hoje: string = hojeISO()): boolean {
  if (!ultimo) return true;
  return (Date.parse(hoje) - Date.parse(ultimo)) / 86_400_000 >= 7;
}
