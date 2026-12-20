import type { EnrichedTaskRow } from './taskRows';
import { FILAS, pesoDeSinais, type Fila } from './filaTarefas';
import { aberta, type ResumoGrupo } from './agrupamentoDono';
import { ROTULO_FILA } from './filaRotulos';

/**
 * A Lista agrupada por FILA: Agora · Próximo · Depois, nessa ordem, e no fim as
 * linhas encerradas que o filtro de status deixou na tela — concluída não tem
 * fila a cumprir, mas sumir da lista quando alguém pediu para vê-la seria
 * mentira.
 */
export type IdGrupoFila = Fila | 'encerradas';

export interface GrupoFila extends ResumoGrupo {
  id: IdGrupoFila;
  /** Discriminante: a tela escolhe cabeçalho e coluna extra por ele. */
  tipoGrupo: 'fila';
  /** Linhas abertas deste grupo sem dono — pedem "Declarar dono". */
  semDonoN: number;
}

const ORDEM_FILA: Record<Fila, number> = { agora: 0, proximo: 1, depois: 2 };

function prazoMs(row: EnrichedTaskRow): number {
  return row.task.prazo ? Date.parse(row.task.prazo) : Number.POSITIVE_INFINITY;
}

/**
 * Ordem de trabalho: a faixa primeiro; dentro dela, mais sinais e sinais mais
 * graves antes (`pesoDeSinais`); depois o prazo mais próximo; sem prazo no fim.
 * Empate total mantém a ordem de chegada (o sort do JS é estável).
 */
export function compararPorFila(a: EnrichedTaskRow, b: EnrichedTaskRow): number {
  if (a.fila !== b.fila) return ORDEM_FILA[a.fila] - ORDEM_FILA[b.fila];
  return compararNaFaixa(a, b);
}

export function compararNaFaixa(a: EnrichedTaskRow, b: EnrichedTaskRow): number {
  const peso = pesoDeSinais(b.sinais) - pesoDeSinais(a.sinais);
  if (peso !== 0) return peso;
  const pa = prazoMs(a);
  const pb = prazoMs(b);
  if (pa === pb) return 0;
  return pa < pb ? -1 : 1;
}

function novoGrupo(id: IdGrupoFila): GrupoFila {
  return {
    id, tipoGrupo: 'fila',
    nome: id === 'encerradas' ? 'Encerradas' : ROTULO_FILA[id],
    semDono: false, inativa: false, linhas: [], semDonoN: 0,
    abertas: 0, atrasadas: 0, riscoCritico: 0, aFazer: 0, emAndamento: 0, concluidas: 0,
  };
}

/**
 * Um grupo por faixa que tem linha na tela; grupo vazio não existe. Com
 * `ordenar`, cada faixa sai em ordem de trabalho; sem, mantém a ordem recebida
 * (quem clicou em "Prazo" no cabeçalho da tabela pediu aquela).
 */
export function agruparListaPorFila(
  rows: readonly EnrichedTaskRow[], opcoes: { ordenar?: boolean } = {},
): GrupoFila[] {
  const { ordenar = true } = opcoes;
  const grupos = new Map<IdGrupoFila, GrupoFila>();
  for (const id of [...FILAS, 'encerradas' as const]) grupos.set(id, novoGrupo(id));

  for (const row of rows) {
    const g = grupos.get(aberta(row) ? row.fila : 'encerradas')!;
    g.linhas.push(row);
    if (row.normSt === 'Concluída') g.concluidas++;
    if (!aberta(row)) continue;
    g.abertas++;
    if (row.normSt === 'Em andamento') g.emAndamento++;
    else g.aFazer++;
    if (row.atrasada) g.atrasadas++;
    if (row.sinais.includes('risco_critico')) g.riscoCritico++;
    if (!row.task.dono_id) g.semDonoN++;
  }

  const saida = [...grupos.values()].filter(g => g.linhas.length > 0);
  if (ordenar) for (const g of saida) g.linhas.sort(compararNaFaixa);
  return saida;
}

/**
 * Colunas do Quadro por fila: sempre as três, só com trabalho aberto, em ordem
 * de trabalho. As encerradas saem para uma coluna própria, como na Lista: dentro
 * das faixas elas inflavam o "Depois" de 30 para 211 cartões, e a fila de uma
 * tarefa concluída não diz mais nada.
 */
export function colunasDaFila(
  rows: readonly EnrichedTaskRow[],
): Record<Fila, EnrichedTaskRow[]> & { encerradas: EnrichedTaskRow[] } {
  const out = { agora: [], proximo: [], depois: [], encerradas: [] } as
    Record<Fila, EnrichedTaskRow[]> & { encerradas: EnrichedTaskRow[] };
  for (const r of rows) (aberta(r) ? out[r.fila] : out.encerradas).push(r);
  for (const f of FILAS) out[f].sort(compararNaFaixa);
  return out;
}
