// Recortes da aba Tarefas que não dependem de tela: a situação (abertas,
// encerradas, todas), o que falta (dono, prazo, atraso), as pílulas da barra e a
// lista de tipos do filtro.
//
// Funções puras, como o resto de `lib/`. A régua de "sem dono", "sem prazo" e
// "atrasada" é a de `saudeTrabalho` (`portfolioMetrics.ts`): o título da aba e o
// Painel contam por ela, e a pílula tem de abrir as mesmas linhas.
import type { EnrichedTaskRow } from './taskRows';
import { chaveDoNome } from './nomes';

/**
 * A pergunta da aba é "o que falta fazer". O padrão é Abertas: abrir com as
 * 233 linhas, 182 delas concluídas, enterrava as 50 que importam.
 */
export type Situacao = 'abertas' | 'encerradas' | 'todas';
export const SITUACOES: readonly Situacao[] = ['abertas', 'encerradas', 'todas'];

/** O que falta numa tarefa aberta, a mesma pergunta das lacunas do Painel. */
export type FaltaDaTarefa = 'atrasadas' | 'semDono' | 'semPrazo';

/** As pílulas da barra: uma pergunta cada, no lugar dos quatro números e da situação. */
export type PilulaTarefas = Situacao | FaltaDaTarefa | 'minhas';

function estaAberta(row: Pick<EnrichedTaskRow, 'normSt'>): boolean {
  return row.normSt !== 'Concluída' && row.normSt !== 'Cancelada';
}

export function naSituacao(row: Pick<EnrichedTaskRow, 'normSt'>, situacao: Situacao): boolean {
  if (situacao === 'todas') return true;
  return situacao === 'abertas' ? estaAberta(row) : !estaAberta(row);
}

/** Mesma régua de `saudeTrabalho`: só trabalho aberto; rotina não tem prazo. */
export function comFalta(row: EnrichedTaskRow, falta: FaltaDaTarefa): boolean {
  if (!estaAberta(row)) return false;
  if (falta === 'atrasadas') return row.atrasada;
  if (falta === 'semDono') return !row.task.dono_id;
  return row.task.triagem !== 'rotina' && !row.task.prazo;
}

/** A mesma regra conta a pílula e filtra a lista: o número é o de linhas que ela abre. */
export function naPilula(row: EnrichedTaskRow, pilula: PilulaTarefas, autorId: string | null): boolean {
  if (pilula === 'minhas') return autorId != null && estaAberta(row) && row.task.dono_id === autorId;
  if (pilula === 'abertas' || pilula === 'encerradas' || pilula === 'todas') return naSituacao(row, pilula);
  return comFalta(row, pilula);
}

/**
 * Tipos para o filtro: um por grafia equivalente (`chaveDoNome`, sem acento e
 * sem caixa), escrito como a maioria escreve, em ordem alfabética, e só os que
 * têm tarefa nas linhas recebidas. Eram 44 opções fora de ordem, com
 * "Melhoria" e "MELHORIA" lado a lado.
 */
export function tiposDoRecorte(rows: readonly Pick<EnrichedTaskRow, 'task'>[]): string[] {
  const grafias = new Map<string, Map<string, number>>();
  for (const { task } of rows) {
    const tipo = (task.tipo ?? '').trim();
    if (!tipo) continue;
    const chave = chaveDoNome(tipo);
    const porGrafia = grafias.get(chave) ?? new Map<string, number>();
    porGrafia.set(tipo, (porGrafia.get(tipo) ?? 0) + 1);
    grafias.set(chave, porGrafia);
  }
  const escolhidas = [...grafias.values()].map(porGrafia => (
    [...porGrafia.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0][0]
  ));
  return escolhidas.sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/**
 * As opções do filtro com o tipo escolhido garantido entre elas. Trocar de
 * situação pode tirar da lista o tipo que está filtrando ("Melhoria" só tem
 * linha aberta); sem ele, o select aparecia em branco e a lista vazia, sem
 * dizer por quê. O filtro continua valendo e continua à vista.
 */
export function comTipoEscolhido(opcoes: readonly string[], escolhido: string): string[] {
  if (escolhido === 'Todos' || !escolhido.trim() || opcoes.some(o => mesmoTipo(o, escolhido))) return [...opcoes];
  return [...opcoes, escolhido].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** O filtro de tipo casa pela mesma chave da lista: escolher "Melhoria" traz "MELHORIA". */
export function mesmoTipo(a: string | null | undefined, b: string): boolean {
  return chaveDoNome((a ?? '').trim()) === chaveDoNome(b.trim());
}
