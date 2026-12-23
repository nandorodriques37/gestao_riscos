// Montagem da aba Objetivos: junta, por objetivo, o que as funções puras de
// `portfolioMetrics` já calculam. Nada aqui é régua nova — progresso, impacto
// e ameaça saem de lá; este arquivo só evita que a linha, o detalhe, a faixa
// de KPI e o rodapé chamem a mesma função cada um por conta própria e
// divirjam no dia em que um deles esquecer um argumento.
import type {
  AcaoRisco, Iniciativa, Kr, Medicao, Objetivo, Pessoa, StatusObjetivo, StoredRiskRecord,
} from '../../types';
import type { BadgeKind } from '../../lib/calculations';
import {
  ameacasDoObjetivo, ameacasSomadas, impactoDoObjetivo, iniciativaAtiva, leiturasPorKr, progressoPeloKr,
  saudeObjetivos, hojeISO,
  type AmeacasDoObjetivo, type ContagemAmeacas, type ImpactoDoObjetivo, type ProgressoObjetivo,
} from '../../lib/portfolioMetrics';
import { formatarData } from '../../lib/portfolioLabels';
import { OBJETIVO_BALDE } from '../../lib/portfolioUi';
import { iniciativaAberta, ritmoDoKr, type RitmoKr } from '../../lib/planoKr';

/** Um KR na linha do objetivo: a régua dele, o ritmo e quem o move. */
export interface KrDaLinha {
  kr: Kr;
  /** 1, 2 ou 3 — a posição dentro do objetivo. */
  n: number;
  ritmo: RitmoKr;
  /** Iniciativas ABERTAS do objetivo que declaram mover este KR. */
  movem: Iniciativa[];
}

export interface LinhaObjetivo {
  objetivo: Objetivo;
  /** A descrição, com recuo — botão sem texto não dá nem para clicar. */
  nome: string;
  /** Balde temporário da migração: caixa de entrada, não direção. */
  balde: boolean;
  /** Ativo sem iniciativa ativa: é intenção, não plano. */
  orfao: boolean;
  /** Nome do dono; null = ninguém responde. */
  dono: string | null;
  /** Os KRs do objetivo, na ordem. O primeiro é o número da linha. */
  krs: KrDaLinha[];
  /** O KR 1: é ele que a linha, a tendência e o sparkline mostram. */
  progresso: ProgressoObjetivo;
  /** Sem KR, ou o KR 1 sem partida ou meta: não há caminho — diferente de "ninguém mediu". */
  semMeta: boolean;
  /** Pronto para declarar atingido: a série cobriu o caminho e ainda está ativo. */
  pronto: boolean;
  impacto: ImpactoDoObjetivo;
  ameacas: AmeacasDoObjetivo<StoredRiskRecord>;
  /** Concluídas, na mesma régua do `entregue`. */
  entregues: Iniciativa[];
  /** Ativas (`iniciativaAtiva`), na mesma régua do `emJogo`. */
  emCurso: Iniciativa[];
  /** Não priorizadas, canceladas e sem status: fora das duas contas. */
  foraDaConta: Iniciativa[];
  /** Concluídas sem `impacto_rs`: o entregue mente por baixo. */
  entreguesSemValor: number;
  /** Ativas sem `impacto_rs`: o em jogo mente por baixo. */
  emCursoSemValor: number;
}

export function ehBalde(o: Pick<Objetivo, 'descricao'>): boolean {
  return o.descricao === OBJETIVO_BALDE;
}

interface Entrada {
  objetivos: Objetivo[];
  iniciativas: Iniciativa[];
  medicoes: Medicao[];
  krs: Kr[];
  acoes: AcaoRisco[];
  riscos: StoredRiskRecord[];
  pessoas: Pessoa[];
  /** 'YYYY-MM-DD'; padrão, hoje. O ritmo do KR depende do dia. */
  hoje?: string;
}

/** Uma linha por objetivo, indexada por id. */
export function montarLinhas(e: Entrada): Map<string, LinhaObjetivo> {
  const nomePessoa = new Map(e.pessoas.map(p => [p.id, p.nome]));
  const porObjetivo = new Map<string, Iniciativa[]>();
  for (const i of e.iniciativas) {
    if (!i.objetivo_id) continue;
    const lista = porObjetivo.get(i.objetivo_id) ?? [];
    lista.push(i);
    porObjetivo.set(i.objetivo_id, lista);
  }

  const series = leiturasPorKr(e.krs, e.medicoes);
  const hoje = e.hoje ?? hojeISO();
  const linhas = new Map<string, LinhaObjetivo>();
  for (const o of e.objetivos) {
    const daqui = porObjetivo.get(o.id) ?? [];
    const entregues = daqui.filter(i => i.status === 'concluida');
    const emCurso = daqui.filter(iniciativaAtiva);
    const foraDaConta = daqui.filter(i => i.status !== 'concluida' && !iniciativaAtiva(i));
    const balde = ehBalde(o);
    const progresso = progressoPeloKr(o.id, e.krs, series);
    const krs: KrDaLinha[] = e.krs.filter(k => k.objetivo_id === o.id).map((kr, n) => ({
      kr,
      n: n + 1,
      ritmo: ritmoDoKr(kr, series.get(kr.id) ?? [], hoje),
      movem: daqui.filter(i => i.kr_id === kr.id && iniciativaAberta(i)),
    }));
    const kr1 = krs[0]?.kr ?? null;
    linhas.set(o.id, {
      objetivo: o,
      nome: o.descricao || 'Objetivo sem descrição',
      balde,
      orfao: !balde && o.status === 'ativo' && emCurso.length === 0,
      dono: o.dono_id ? nomePessoa.get(o.dono_id) ?? 'Dono removido' : null,
      krs,
      progresso,
      semMeta: !kr1 || kr1.baseline == null || kr1.meta == null || kr1.baseline === kr1.meta,
      // Mesma régua de `saudeObjetivos`: TODOS os KRs cobriram o caminho.
      pronto: o.status === 'ativo' && krs.length > 0 && krs.every(k => k.ritmo.pct === 1),
      impacto: impactoDoObjetivo(o.id, e.iniciativas),
      ameacas: ameacasDoObjetivo(o.id, e.iniciativas, e.acoes, e.riscos),
      entregues,
      emCurso,
      foraDaConta,
      entreguesSemValor: entregues.filter(i => i.impacto_rs == null).length,
      emCursoSemValor: emCurso.filter(i => i.impacto_rs == null).length,
    });
  }
  return linhas;
}

export interface TotaisObjetivos {
  /** Linhas somadas — os visíveis, balde incluído. */
  n: number;
  entregue: number;
  emJogo: number;
  concluidas: number;
  ativas: number;
  entreguesSemValor: number;
  emCursoSemValor: number;
  /** Cada risco uma vez só, mesmo quando ameaça dois objetivos. */
  ameacas: ContagemAmeacas;
  /** Ativos que não são o balde: a base de "indicadores melhorando". */
  ativos: number;
  melhorando: number;
  /** Prontos para declarar atingido (`saudeObjetivos`). */
  prontos: number;
  /** Sem indicador + sem medição, entre os ativos. */
  semNumero: number;
  /**
   * Maior entregue + em jogo de uma linha: a régua COMPARTILHADA das barras
   * de impacto. Cada linha na própria escala faria R$ 40 mil e R$ 4 mi
   * encherem a mesma largura.
   */
  escala: number;
}

/** Os totais da faixa de KPI e do rodapé da lista — a mesma conta nos dois lugares. */
export function somarTotais(linhas: LinhaObjetivo[], medicoes: Medicao[], krs: Kr[]): TotaisObjetivos {
  const ativos = linhas.filter(l => !l.balde && l.objetivo.status === 'ativo');
  const saude = saudeObjetivos(ativos.map(l => l.objetivo), medicoes, krs);
  const soma = (f: (l: LinhaObjetivo) => number) => linhas.reduce((s, l) => s + f(l), 0);
  return {
    n: linhas.length,
    entregue: soma(l => l.impacto.entregue),
    emJogo: soma(l => l.impacto.emJogo),
    concluidas: soma(l => l.impacto.concluidas),
    ativas: soma(l => l.impacto.ativas),
    entreguesSemValor: soma(l => l.entreguesSemValor),
    emCursoSemValor: soma(l => l.emCursoSemValor),
    ameacas: ameacasSomadas(linhas.map(l => l.ameacas)),
    ativos: ativos.length,
    melhorando: ativos.filter(l => l.progresso.tendencia === 'melhorou').length,
    prontos: saude.prontosParaAtingir.length,
    semNumero: saude.semIndicador + saude.semMedicao,
    escala: Math.max(0, ...linhas.map(l => l.impacto.entregue + l.impacto.emJogo)),
  };
}

/**
 * O número do KR como foi digitado, até duas casas: arredondar a meta de 5,89
 * para 5,9 muda a meta. De 1 milhão em diante, "15,25 mi".
 */
export function numeroIndicador(v: number | null): string {
  if (v == null) return '—';
  const milhoes = Math.abs(v) >= 1e6;
  const n = (milhoes ? v / 1e6 : v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return milhoes ? `${n} mi` : n;
}

/** O número com a unidade do KR: "5,89 %", "41 dias", "R$ 15 mi". */
export function valorDoKr(v: number | null, unidade: string): string {
  const n = numeroIndicador(v);
  if (v == null || !unidade) return n;
  return unidade === 'R$' ? `R$ ${n}` : `${n} ${unidade}`;
}

/** "de 44 para 41 dias"; sem partida, "meta R$ 15 mi"; sem meta, nada. */
export function caminhoDoKr({ baseline, meta, unidade }: Pick<Kr, 'baseline' | 'meta' | 'unidade'>): string | null {
  if (meta == null) return null;
  if (baseline == null) return `meta ${valorDoKr(meta, unidade)}`;
  const partida = unidade === 'R$' ? valorDoKr(baseline, unidade) : numeroIndicador(baseline);
  return `de ${partida} para ${valorDoKr(meta, unidade)}`;
}

const casas = (v: number | null) => (v == null ? 0 : String(v).split('.')[1]?.length ?? 0);

/**
 * Onde a trilha pedia que o KR estivesse hoje, com as casas da própria régua (e
 * ao menos uma): entre 6,2 e 5,89, uma casa só esconderia o caminho. Null
 * quando não há trilha ou a meta já foi batida — nada a pedir.
 */
export function pedidoDeHoje(
  kr: Pick<Kr, 'baseline' | 'meta'>, ritmo: Pick<RitmoKr, 'valorEsperado' | 'pct'>,
): number | null {
  if (ritmo.valorEsperado == null || ritmo.pct === 1) return null;
  return Number(ritmo.valorEsperado.toFixed(Math.min(2, Math.max(1, casas(kr.baseline), casas(kr.meta)))));
}

/** A série em uma frase, para o `aria-label` do gráfico — o traço sozinho não fala. */
export function descreverSerie(serie: { data: string; valor: number }[], unidade: string): string {
  if (serie.length === 0) return 'Nenhuma medição';
  const ultimo = serie[serie.length - 1];
  const leitura = (p: { data: string; valor: number }) => `${valorDoKr(p.valor, unidade)} em ${formatarData(p.data)}`;
  if (serie.length === 1) return `Uma leitura: ${leitura(ultimo)}`;
  return `${serie.length} leituras, de ${leitura(serie[0])} a ${leitura(ultimo)}`;
}

export const ROTULO_TENDENCIA: Record<NonNullable<ProgressoObjetivo['tendencia']>, string> = {
  melhorou: 'melhorou', piorou: 'piorou', estavel: 'estável',
};

/** Seta + palavra, nunca só a cor. */
export const SETA_TENDENCIA: Record<NonNullable<ProgressoObjetivo['tendencia']>, string> = {
  melhorou: '▲', piorou: '▼', estavel: '=',
};

/** Badge do status do objetivo: verde só quando a meta caiu de fato. */
export const BADGE_STATUS_OBJETIVO: Record<StatusObjetivo, BadgeKind> = {
  ativo: 'neutro', atingido: 'ok', abandonado: 'neutro', '': 'neutro',
};
