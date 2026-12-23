// Modo Planilha da aba Tarefas: uma tabela plana, uma linha por tarefa, as
// colunas da planilha de pendências que o time já usava (Frente, Pendência, O
// que precisa ser feito, Prazo, Urgência, Responsável, Quem aguarda, Origem,
// Status, Observação) mais o risco vinculado.
//
// Funções puras: ordem, filtro por coluna e CSV. A tela (`TarefasPlanilha`)
// não recalcula nada disso — e o CSV sai das MESMAS linhas que ela mostra.
import { TASK_STATUSES, type Task, type TaskStatus } from '../types';
import type { EnrichedTaskRow } from './taskRows';
import { FILAS, type Fila } from './filaTarefas';
import { ROTULO_FILA } from './filaRotulos';
import { chaveDoNome } from './nomes';

export type ColunaPlanilha =
  | 'frente' | 'tarefa' | 'detalhes' | 'prazo' | 'fila' | 'responsavel'
  | 'quem_aguarda' | 'origem' | 'status' | 'obs' | 'risco';

/** Como a célula se edita. Nulo = só leitura (o risco: quem liga é o plano de ação). */
export type EditorPlanilha = 'texto' | 'textoLongo' | 'data' | 'fila' | 'status' | 'dono' | null;

export interface DefColuna {
  id: ColunaPlanilha;
  rotulo: string;
  /** Largura inicial, em px. */
  largura: number;
  editor: EditorPlanilha;
  /** Texto longo e único por linha (título, detalhes, obs) não tem filtro de valor. */
  filtravel: boolean;
}

/**
 * O que se decide vem antes do que se consulta: até Responsável cabe numa tela de
 * 1440px, e Status fica ao lado da Fila. É também a ordem do CSV.
 */
export const COLUNAS_PLANILHA: readonly DefColuna[] = [
  { id: 'frente', rotulo: 'Frente', largura: 140, editor: 'texto', filtravel: true },
  { id: 'tarefa', rotulo: 'Tarefa', largura: 260, editor: 'textoLongo', filtravel: false },
  { id: 'detalhes', rotulo: 'O que precisa ser feito', largura: 220, editor: 'textoLongo', filtravel: false },
  { id: 'prazo', rotulo: 'Prazo', largura: 124, editor: 'data', filtravel: true },
  { id: 'fila', rotulo: 'Fila', largura: 104, editor: 'fila', filtravel: true },
  { id: 'status', rotulo: 'Status', largura: 132, editor: 'status', filtravel: true },
  { id: 'responsavel', rotulo: 'Responsável', largura: 156, editor: 'dono', filtravel: true },
  { id: 'quem_aguarda', rotulo: 'Quem aguarda', largura: 160, editor: 'texto', filtravel: true },
  { id: 'origem', rotulo: 'Origem', largura: 150, editor: 'texto', filtravel: true },
  { id: 'obs', rotulo: 'Observações', largura: 260, editor: 'textoLongo', filtravel: false },
  { id: 'risco', rotulo: 'Risco', largura: 200, editor: null, filtravel: true },
];

/** Encerrada sai da fila: a célula mostra travessão e não edita. */
export function encerrada(row: Pick<EnrichedTaskRow, 'normSt'>): boolean {
  return row.normSt === 'Concluída' || row.normSt === 'Cancelada';
}

/** A célula aceita edição nesta linha? Fila de encerrada e prazo de rotina, não. */
export function editavel(row: EnrichedTaskRow, col: DefColuna): boolean {
  if (col.editor == null) return false;
  if (col.id === 'fila') return !encerrada(row);
  if (col.id === 'prazo') return !row.vinculo?.rotina && row.task.triagem !== 'rotina';
  return true;
}

/** O texto que a célula mostra (e que o CSV leva). */
export function textoDaCelula(row: EnrichedTaskRow, col: ColunaPlanilha): string {
  const t = row.task;
  switch (col) {
    case 'frente': return (t.tipo ?? '').trim();
    case 'tarefa': return t.tarefa ?? '';
    case 'detalhes': return t.detalhes ?? '';
    case 'prazo': return t.prazo ?? '';
    case 'fila': return encerrada(row) ? '' : ROTULO_FILA[row.fila];
    case 'responsavel': return row.dono;
    case 'quem_aguarda': return t.quem_aguarda ?? '';
    case 'origem': return t.origem ?? '';
    case 'status': return row.normSt;
    case 'obs': return t.obs ?? '';
    case 'risco': return row.vinculo ? (row.vinculo.orfa ? 'Risco excluído' : row.vinculo.risco) : '';
  }
}

// ---------- Edição ----------

/** Valor cru que o editor da coluna começa mostrando. */
export function valorDoEditor(row: EnrichedTaskRow, col: ColunaPlanilha): string {
  const t = row.task;
  switch (col) {
    case 'frente': return t.tipo ?? '';
    case 'tarefa': return t.tarefa ?? '';
    case 'detalhes': return t.detalhes ?? '';
    case 'obs': return t.obs ?? '';
    case 'quem_aguarda': return t.quem_aguarda ?? '';
    case 'origem': return t.origem ?? '';
    case 'prazo': return t.prazo ?? '';
    case 'fila': return row.fila;
    case 'status': return row.normSt;
    case 'responsavel': return t.dono_id ?? '';
    default: return '';
  }
}

/**
 * O que gravar, ou nulo quando nada muda (ou o valor não vale: título vazio,
 * ano pela metade). Texto de uma linha só é aparado; texto longo vai como foi
 * escrito.
 */
export function patchDaCelula(row: EnrichedTaskRow, col: ColunaPlanilha, valor: string): Partial<Task> | null {
  const antes = valorDoEditor(row, col);
  if (valor === antes) return null;
  switch (col) {
    case 'frente': return valor.trim() === antes.trim() ? null : { tipo: valor.trim() };
    case 'tarefa': return !valor.trim() || valor.trim() === antes.trim() ? null : { tarefa: valor.trim() };
    case 'detalhes': return { detalhes: valor };
    case 'obs': return { obs: valor };
    case 'quem_aguarda': return valor.trim() === antes.trim() ? null : { quem_aguarda: valor.trim() };
    case 'origem': return valor.trim() === antes.trim() ? null : { origem: valor.trim() };
    // O Chrome entrega o ano aos pedaços: "0002-…" não é data de ninguém.
    case 'prazo': return valor && valor < '2000-01-01' ? null : { prazo: valor || null };
    case 'fila': return { fila: valor as Fila };
    case 'status': return { status: valor as TaskStatus };
    case 'responsavel': return valor ? { dono_id: valor } : null;
    default: return null;
  }
}

// ---------- Filtro por coluna ----------

/** Por coluna, os valores marcados. Ausente ou vazio = todos (como o filtro de pessoas). */
export type FiltrosPlanilha = Partial<Record<ColunaPlanilha, string[]>>;

export const VAZIO = '__vazio__';

const ROTULO_VAZIO: Partial<Record<ColunaPlanilha, string>> = {
  frente: 'Sem frente',
  responsavel: 'Sem dono',
  quem_aguarda: 'Ninguém aguarda',
  origem: 'Sem origem',
  fila: 'Encerrada',
  risco: 'Sem risco',
};

/** Prazo filtra por faixa, não por data: 40 datas diferentes não ajudam ninguém. */
const FAIXAS_PRAZO = ['atrasada', 'semana', 'adiante', 'sem', 'rotina', 'encerrada'] as const;
const ROTULO_PRAZO: Record<(typeof FAIXAS_PRAZO)[number], string> = {
  atrasada: 'Atrasada',
  semana: 'Vence em 7 dias',
  adiante: 'Mais adiante',
  sem: 'Sem prazo',
  rotina: 'Rotina',
  encerrada: 'Encerrada',
};

function faixaDoPrazo(row: EnrichedTaskRow): (typeof FAIXAS_PRAZO)[number] {
  if (row.vinculo?.rotina || row.task.triagem === 'rotina') return 'rotina';
  // Encerrada não atrasa nem vence (`buildTaskRows` zera os dois sinais):
  // sem esta faixa, toda concluída com prazo cairia em "Mais adiante".
  if (encerrada(row)) return 'encerrada';
  if (!row.task.prazo) return 'sem';
  if (row.atrasada) return 'atrasada';
  if (row.venceEmDias != null) return 'semana';
  return 'adiante';
}

/** A chave do valor da linha numa coluna: é o que o filtro casa. */
export function valorDoFiltro(row: EnrichedTaskRow, col: ColunaPlanilha): string {
  switch (col) {
    case 'prazo': return faixaDoPrazo(row);
    case 'fila': return encerrada(row) ? VAZIO : row.fila;
    case 'status': return row.normSt;
    case 'responsavel': return row.task.dono_id ?? VAZIO;
    case 'risco': return row.vinculo ? row.vinculo.riscoId : VAZIO;
    default: {
      // Texto livre casa sem acento e sem caixa: "MELHORIA" e "Melhoria" são um.
      const texto = textoDaCelula(row, col).trim();
      return texto ? chaveDoNome(texto) : VAZIO;
    }
  }
}

export interface OpcaoFiltro {
  valor: string;
  rotulo: string;
  n: number;
}

/** Ordem fixa onde ela significa algo (fila, status, prazo); o resto por nome, vazio no fim. */
function ordemFixa(col: ColunaPlanilha): readonly string[] | null {
  if (col === 'fila') return [...FILAS, VAZIO];
  if (col === 'status') return TASK_STATUSES;
  if (col === 'prazo') return FAIXAS_PRAZO;
  return null;
}

export function opcoesDoFiltro(rows: readonly EnrichedTaskRow[], col: ColunaPlanilha): OpcaoFiltro[] {
  const porValor = new Map<string, { contagem: Map<string, number>; n: number }>();
  for (const row of rows) {
    const valor = valorDoFiltro(row, col);
    const grafia = textoDaCelula(row, col).trim();
    const item = porValor.get(valor) ?? { contagem: new Map(), n: 0 };
    item.n += 1;
    item.contagem.set(grafia, (item.contagem.get(grafia) ?? 0) + 1);
    porValor.set(valor, item);
  }
  const rotuloDe = (valor: string, contagem: Map<string, number>): string => {
    if (valor === VAZIO) return ROTULO_VAZIO[col] ?? '(vazio)';
    if (col === 'prazo') return ROTULO_PRAZO[valor as keyof typeof ROTULO_PRAZO];
    if (col === 'fila') return ROTULO_FILA[valor as keyof typeof ROTULO_FILA];
    // A grafia da maioria, como as frentes do agrupamento.
    return [...contagem.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0]?.[0] || '(sem nome)';
  };
  const opcoes = [...porValor.entries()].map(([valor, { contagem, n }]) => ({ valor, rotulo: rotuloDe(valor, contagem), n }));
  const fixa = ordemFixa(col);
  return opcoes.sort((a, b) => {
    if (fixa) return fixa.indexOf(a.valor) - fixa.indexOf(b.valor);
    if ((a.valor === VAZIO) !== (b.valor === VAZIO)) return a.valor === VAZIO ? 1 : -1;
    return a.rotulo.localeCompare(b.rotulo, 'pt-BR');
  });
}

export function filtroAtivo(filtros: FiltrosPlanilha, col: ColunaPlanilha): boolean {
  return (filtros[col]?.length ?? 0) > 0;
}

export function aplicarFiltros(rows: readonly EnrichedTaskRow[], filtros: FiltrosPlanilha): EnrichedTaskRow[] {
  const ativos = (Object.entries(filtros) as [ColunaPlanilha, string[] | undefined][])
    .filter(([, v]) => v && v.length > 0)
    .map(([col, v]) => [col, new Set(v)] as const);
  if (ativos.length === 0) return [...rows];
  return rows.filter(row => ativos.every(([col, set]) => set.has(valorDoFiltro(row, col))));
}

/**
 * Liga e desliga um valor. Marcar todos volta ao vazio (= todos), como o
 * filtro de pessoas: não há estado "tudo marcado" diferente de "sem filtro".
 */
export function alternarValor(atual: readonly string[] | undefined, valor: string, todos: readonly string[]): string[] {
  const base = atual && atual.length > 0 ? atual : [];
  const proximo = base.includes(valor) ? base.filter(v => v !== valor) : [...base, valor];
  return todos.every(v => proximo.includes(v)) ? [] : proximo;
}

// ---------- Ordem ----------

export interface OrdemPlanilha {
  col: ColunaPlanilha;
  dir: 'asc' | 'desc';
}

function compararTexto(a: string, b: string): number {
  // Vazio no fim nos dois sentidos: quem ordena procura o que está preenchido.
  if (!a !== !b) return a ? -1 : 1;
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
}

function compararCol(a: EnrichedTaskRow, b: EnrichedTaskRow, col: ColunaPlanilha): number {
  if (col === 'fila') {
    const fa = encerrada(a) ? FILAS.length : FILAS.indexOf(a.fila);
    const fb = encerrada(b) ? FILAS.length : FILAS.indexOf(b.fila);
    return fa - fb;
  }
  if (col === 'status') {
    return TASK_STATUSES.indexOf(a.normSt as never) - TASK_STATUSES.indexOf(b.normSt as never);
  }
  return compararTexto(textoDaCelula(a, col), textoDaCelula(b, col));
}

/** Frente e prazo: a leitura da planilha de pendências — por frente, o que vence antes. */
function padrao(a: EnrichedTaskRow, b: EnrichedTaskRow): number {
  return compararCol(a, b, 'frente') || compararCol(a, b, 'prazo') || compararCol(a, b, 'tarefa');
}

/**
 * Sem ordem escolhida: Frente, depois Prazo. Com ordem: a coluna, e o padrão
 * desempata — o vazio fica no fim nos dois sentidos.
 */
export function ordenarPlanilha(rows: readonly EnrichedTaskRow[], ordem: OrdemPlanilha | null): EnrichedTaskRow[] {
  if (!ordem) return [...rows].sort(padrao);
  const dir = ordem.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const ta = ordem.col === 'fila' || ordem.col === 'status' ? 'x' : textoDaCelula(a, ordem.col);
    const tb = ordem.col === 'fila' || ordem.col === 'status' ? 'x' : textoDaCelula(b, ordem.col);
    if (!ta !== !tb) return ta ? -1 : 1;
    return compararCol(a, b, ordem.col) * dir || padrao(a, b);
  });
}

/** Clique no cabeçalho: crescente, decrescente, volta ao padrão. */
export function proximaOrdem(atual: OrdemPlanilha | null, col: ColunaPlanilha): OrdemPlanilha | null {
  if (!atual || atual.col !== col) return { col, dir: 'asc' };
  if (atual.dir === 'asc') return { col, dir: 'desc' };
  return null;
}

/** O que a tela mostra: filtro por coluna sobre a lista já recortada, depois a ordem. */
export function linhasDaPlanilha(
  rows: readonly EnrichedTaskRow[], filtros: FiltrosPlanilha, ordem: OrdemPlanilha | null,
): EnrichedTaskRow[] {
  return ordenarPlanilha(aplicarFiltros(rows, filtros), ordem);
}

// ---------- CSV ----------

function esc(v: string): string {
  return '"' + v.replace(/"/g, '""') + '"';
}

/** As colunas e a ordem da tela — o arquivo é a planilha que se está vendo. */
export function planilhaParaCSV(rows: readonly EnrichedTaskRow[]): string {
  const cab = COLUNAS_PLANILHA.map(c => esc(c.rotulo)).join(';');
  const linhas = rows.map(row => COLUNAS_PLANILHA.map(c => esc(textoDaCelula(row, c.id))).join(';'));
  return [cab, ...linhas].join('\r\n');
}
