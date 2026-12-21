// Métricas do portfólio — funções puras, uma por pergunta que o Painel precisa
// responder. Nada aqui toca rede, relógio global ou estado: tudo que depende de
// "hoje" recebe a data por parâmetro, para o teste não depender do calendário.
//
// Datas viajam como 'YYYY-MM-DD' e são comparadas em UTC. Comparar por objeto
// `Date` local traria horário de verão para dentro de contagem de dias.
import type {
  AcaoRisco, FonteIniciativa, Iniciativa, Kr, Marco, Medicao, Objetivo, Pessoa,
  RiskRecord, StatusIniciativa, VetorIniciativa,
} from '../types';
import { STATUS_INICIATIVA } from '../types';
// A faixa de criticidade e a normalização de status vêm de onde a tabela e o
// quadro já as leem. Uma segunda régua aqui daria dois números para a mesma
// pergunta — que é exatamente o problema que estas métricas vieram resolver.
import { computeScore, scoreTier, type TierKind } from './calculations';
import { normTaskStatus } from './taskCalculations';

/* ------------------------------------------------------------------ */
/* Conjuntos de status                                                 */
/* ------------------------------------------------------------------ */

/**
 * Portfólio comprometido: já saiu de ideia e ainda não terminou. `backlog` não
 * conta porque ninguém se comprometeu; `pausada` conta porque o impacto segue
 * prometido, mesmo parado.
 */
export const STATUS_ATIVOS: readonly StatusIniciativa[] = ['aprovada', 'em_execucao', 'pausada'];

/** WIP é só o que está sendo tocado agora — pausada não ocupa ninguém. */
export const STATUS_EM_EXECUCAO: StatusIniciativa = 'em_execucao';

/** Acima disto, o dono está sobrecarregado. Alerta, nunca bloqueio. */
export const LIMITE_WIP = 2;

/** Sem marco movimentado por mais tempo que isto, a iniciativa é zumbi. */
export const DIAS_PARA_ZUMBI = 30;

/** Acima desta fatia de `evitar_perda`, o portfólio só defende. */
export const LIMITE_DEFENSIVO = 0.7;

/** Situações finais do risco: saiu do radar, de um jeito ou de outro. */
export const SITUACOES_FINAIS: ReadonlySet<string> = new Set(['mitigado', 'obsoleto', 'descartado']);

export function iniciativaAtiva(i: Iniciativa): boolean {
  return STATUS_ATIVOS.includes(i.status);
}

/* ------------------------------------------------------------------ */
/* Datas                                                               */
/* ------------------------------------------------------------------ */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 'YYYY-MM-DD' de hoje, no fuso local — é como o usuário enxerga a data. */
export function hojeISO(hoje: Date = new Date()): string {
  return `${hoje.getFullYear()}-${pad2(hoje.getMonth() + 1)}-${pad2(hoje.getDate())}`;
}

/** Milissegundos UTC de uma data 'YYYY-MM-DD'. */
function emUTC(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

const DIA_MS = 86_400_000;

/** Dias de `de` até `ate`. Positivo quando `ate` é mais tarde. */
export function diasEntre(de: string | null, ate: string | null): number | null {
  if (!de || !ate) return null;
  const a = emUTC(de);
  const b = emUTC(ate);
  if (a == null || b == null) return null;
  return Math.round((b - a) / DIA_MS);
}

/** Período 'AAAA-MM' de uma data. */
export function periodoDe(iso: string): string {
  return iso.slice(0, 7);
}

/**
 * Lista de períodos 'AAAA-MM' que a janela cobre, inclusive nas pontas.
 * Uma janela sem fim, ou invertida, vale um mês — o do início.
 */
export function mesesNoIntervalo(inicio: string | null, fim: string | null): string[] {
  if (!inicio) return [];
  const ini = periodoDe(inicio);
  if (!fim) return [ini];
  const f = periodoDe(fim);
  if (f < ini) return [ini];

  const meses: string[] = [];
  let ano = Number(ini.slice(0, 4));
  let mes = Number(ini.slice(5, 7));
  for (let i = 0; i < 600; i++) {
    const atual = `${ano}-${pad2(mes)}`;
    meses.push(atual);
    if (atual === f) break;
    mes++;
    if (mes > 12) { mes = 1; ano++; }
  }
  return meses;
}

/* ------------------------------------------------------------------ */
/* Impacto comprometido                                                */
/* ------------------------------------------------------------------ */

export interface ImpactoPorObjetivo {
  objetivo: Objetivo | null;
  iniciativas: number;
  impacto: number;
}

export interface ImpactoComprometido {
  total: number;
  porObjetivo: ImpactoPorObjetivo[];
  /** Iniciativas ativas sem valor de impacto preenchido — o total mente por baixo. */
  semValor: number;
}

/** Σ `impacto_rs` das iniciativas ativas, por objetivo. Traduz portfólio em R$. */
export function impactoComprometido(
  iniciativas: Iniciativa[], objetivos: Objetivo[],
): ImpactoComprometido {
  const ativas = iniciativas.filter(iniciativaAtiva);
  const porId = new Map(objetivos.map(o => [o.id, o]));
  const acc = new Map<string, { objetivo: Objetivo | null; iniciativas: number; impacto: number }>();
  let total = 0;
  let semValor = 0;

  for (const i of ativas) {
    if (i.impacto_rs == null) semValor++;
    const valor = i.impacto_rs ?? 0;
    total += valor;
    const chave = i.objetivo_id ?? '';
    const atual = acc.get(chave) ?? {
      objetivo: i.objetivo_id ? porId.get(i.objetivo_id) ?? null : null,
      iniciativas: 0,
      impacto: 0,
    };
    atual.iniciativas++;
    atual.impacto += valor;
    acc.set(chave, atual);
  }

  return {
    total,
    semValor,
    porObjetivo: [...acc.values()].sort((a, b) => b.impacto - a.impacto),
  };
}

export interface ImpactoDoObjetivo {
  /** Σ `impacto_rs` das iniciativas concluídas — o que já virou resultado. */
  entregue: number;
  /** Σ `impacto_rs` das ativas — a mesma régua de `impactoComprometido`. */
  emJogo: number;
  concluidas: number;
  ativas: number;
  /** Concluídas + ativas sem valor preenchido: os dois totais mentem por baixo. */
  semValor: number;
}

/**
 * O que as entregas de um objetivo já renderam e o que ainda está prometido.
 *
 * `emJogo` usa `iniciativaAtiva`, a mesma régua do total comprometido do
 * Painel: somar aqui com outra lista de status daria dois "em jogo" para a
 * mesma iniciativa. Backlog e cancelada ficam fora dos dois lados — uma
 * ninguém prometeu, a outra ninguém vai entregar.
 */
export function impactoDoObjetivo(objetivoId: string, iniciativas: Iniciativa[]): ImpactoDoObjetivo {
  const r: ImpactoDoObjetivo = { entregue: 0, emJogo: 0, concluidas: 0, ativas: 0, semValor: 0 };

  for (const i of iniciativas) {
    if (i.objetivo_id !== objetivoId) continue;
    const concluida = i.status === 'concluida';
    const ativa = iniciativaAtiva(i);
    if (!concluida && !ativa) continue;

    if (i.impacto_rs == null) r.semValor++;
    const valor = i.impacto_rs ?? 0;
    if (concluida) {
      r.concluidas++;
      r.entregue += valor;
    } else {
      r.ativas++;
      r.emJogo += valor;
    }
  }

  return r;
}

/* ------------------------------------------------------------------ */
/* Marcos: prazo e slip                                                */
/* ------------------------------------------------------------------ */

export interface MarcosNoPrazo {
  noPrazo: number;
  /** Entregues depois da data original, ou vencidos e ainda não entregues. */
  foraDoPrazo: number;
  /** Denominador: já era para ter acontecido. */
  total: number;
  /** Fração 0–1, ou null quando nada venceu ainda. */
  pct: number | null;
}

/**
 * Disciplina de entrega, medida contra a data ORIGINAL — replanejar não
 * conserta o passado.
 *
 * O denominador é o que já venceu: marco entregue, ou marco cuja data original
 * já passou e continua em aberto. Contar só os entregues deixaria um marco seis
 * meses atrasado nunca pesar; contar tudo faria o número cair só porque há
 * trabalho em voo. Cancelado fica de fora: não é promessa quebrada.
 */
export function marcosNoPrazo(marcos: Marco[], hoje: Date = new Date()): MarcosNoPrazo {
  const limite = hojeISO(hoje);
  let noPrazo = 0;
  let foraDoPrazo = 0;

  for (const m of marcos) {
    if (m.status === 'cancelado') continue;
    const original = m.data_plano_original;
    if (!original) continue;

    if (m.status === 'entregue' && m.data_real) {
      if (m.data_real <= original) noPrazo++;
      else foraDoPrazo++;
      continue;
    }
    // Ainda não entregue: só conta se a data original já passou.
    if (original < limite) foraDoPrazo++;
  }

  const total = noPrazo + foraDoPrazo;
  return { noPrazo, foraDoPrazo, total, pct: total === 0 ? null : noPrazo / total };
}

export interface SlipMedio {
  /** Média de dias entre plano atual e plano original, sobre os avaliáveis. */
  diasMedio: number | null;
  /** Marcos com as duas datas preenchidas. */
  avaliados: number;
  /** Quantos de fato escorregaram (slip > 0). */
  replanejados: number;
  /** Média só entre os que escorregaram — o tamanho típico do erro. */
  diasMedioDosReplanejados: number | null;
}

/** Erro de dimensionamento: o quanto as datas andaram desde o plano original. */
export function slipMedio(marcos: Marco[]): SlipMedio {
  const slips: number[] = [];
  for (const m of marcos) {
    if (m.status === 'cancelado') continue;
    const d = diasEntre(m.data_plano_original, m.data_plano_atual);
    if (d != null) slips.push(d);
  }
  const positivos = slips.filter(d => d > 0);
  const media = (xs: number[]) => (xs.length === 0 ? null : xs.reduce((s, x) => s + x, 0) / xs.length);

  return {
    diasMedio: media(slips),
    avaliados: slips.length,
    replanejados: positivos.length,
    diasMedioDosReplanejados: media(positivos),
  };
}

/* ------------------------------------------------------------------ */
/* Carga: WIP e dias-pessoa                                            */
/* ------------------------------------------------------------------ */

export interface WipDono {
  pessoa: Pessoa | null;
  /** Nome legível mesmo quando a iniciativa não tem dono cadastrado. */
  nome: string;
  wip: number;
  acimaDoLimite: boolean;
}

/** Iniciativas em execução por pessoa. Detecta sobrecarga. */
export function wipPorDono(iniciativas: Iniciativa[], pessoas: Pessoa[]): WipDono[] {
  const porId = new Map(pessoas.map(p => [p.id, p]));
  const acc = new Map<string, number>();

  for (const i of iniciativas) {
    if (i.status !== STATUS_EM_EXECUCAO) continue;
    acc.set(i.dono_id ?? '', (acc.get(i.dono_id ?? '') ?? 0) + 1);
  }

  return [...acc.entries()]
    .map(([id, wip]) => {
      const pessoa = id ? porId.get(id) ?? null : null;
      return {
        pessoa,
        nome: pessoa?.nome ?? 'Sem dono',
        wip,
        acimaDoLimite: wip > LIMITE_WIP,
      };
    })
    .sort((a, b) => b.wip - a.wip || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export interface CargaPessoa {
  pessoa: Pessoa;
  /** Dias-pessoa que caem no período, somando as iniciativas ativas. */
  diasNoPeriodo: number;
  /** Teto declarado da pessoa, ou null quando não informado. */
  capacidade: number | null;
  /** Só é verdade quando há capacidade declarada para comparar. */
  acimaDaCapacidade: boolean;
  iniciativas: number;
}

/**
 * Correção da regra 7 do prompt, que comparava `esforco_dias` (dias, total da
 * iniciativa) com `horas_projeto` (horas, mensais) — grandezas diferentes.
 *
 * Aqui o esforço total é espalhado pelos meses da janela `inicio →
 * fim_plano_atual` e só a fatia do período pedido é somada, contra
 * `pessoas.dias_projeto_mes`. As duas pontas ficam em dias-pessoa por mês.
 *
 * Iniciativa sem janela ou sem esforço declarado não entra: chutar aqui daria
 * um alerta que ninguém consegue auditar.
 */
export function cargaPorPessoa(
  iniciativas: Iniciativa[], pessoas: Pessoa[], periodo: string,
): CargaPessoa[] {
  const acc = new Map<string, { dias: number; iniciativas: number }>();

  for (const i of iniciativas) {
    if (!iniciativaAtiva(i) || !i.dono_id || i.esforco_dias == null) continue;
    const meses = mesesNoIntervalo(i.inicio, i.fim_plano_atual ?? i.fim_plano_original);
    if (meses.length === 0 || !meses.includes(periodo)) continue;

    const atual = acc.get(i.dono_id) ?? { dias: 0, iniciativas: 0 };
    atual.dias += i.esforco_dias / meses.length;
    atual.iniciativas++;
    acc.set(i.dono_id, atual);
  }

  const porId = new Map(pessoas.map(p => [p.id, p]));
  return [...acc.entries()]
    .flatMap(([id, { dias, iniciativas: n }]) => {
      const pessoa = porId.get(id);
      if (!pessoa) return [];
      const capacidade = pessoa.dias_projeto_mes;
      return [{
        pessoa,
        diasNoPeriodo: Math.round(dias * 10) / 10,
        capacidade,
        acimaDaCapacidade: capacidade != null && capacidade > 0 && dias > capacidade,
        iniciativas: n,
      }];
    })
    .sort((a, b) => b.diasNoPeriodo - a.diasNoPeriodo);
}

/* ------------------------------------------------------------------ */
/* Concentração do portfólio                                           */
/* ------------------------------------------------------------------ */

/**
 * Status que contam como iniciativa "ativa" na pergunta de concentração: o que
 * foi aprovado ou está sendo tocado. `pausada` fica de fora de propósito — é a
 * pergunta "de quem depende o que está andando", e uma iniciativa parada não
 * anda. (`iniciativaAtiva`, que alimenta carga e capacidade, é outra pergunta
 * e inclui a pausada.)
 */
export const STATUS_CONCENTRACAO: readonly StatusIniciativa[] = ['aprovada', 'em_execucao'];

export interface FatiaDeDono {
  /** `null` = as iniciativas sem dono. */
  pessoa: Pessoa | null;
  n: number;
}

export interface ConcentracaoIniciativas {
  /** Iniciativas aprovadas ou em execução. */
  total: number;
  /** Quem tem alguma, da maior fatia para a menor (empate pelo nome). Sem a fatia "sem dono". */
  porDono: FatiaDeDono[];
  semDono: number;
  /** Maior fatia com dono, ou null quando ninguém é dono de nada. */
  lider: FatiaDeDono | null;
  /** Fatia do líder no total, 0–100 inteiro. */
  pctLider: number;
  /** Os dois seguintes, para a frase "são os próximos naturais". */
  proximos: FatiaDeDono[];
}

/** De quem é cada iniciativa ativa — a base da barra de concentração da aba Pessoas. */
export function concentracaoDeIniciativas(
  iniciativas: Iniciativa[], pessoas: Pessoa[],
): ConcentracaoIniciativas {
  const ativas = iniciativas.filter(i => STATUS_CONCENTRACAO.includes(i.status));
  const porId = new Map(pessoas.map(p => [p.id, p]));
  const contagem = new Map<string, number>();
  let semDono = 0;
  for (const i of ativas) {
    // Dono que a lista de pessoas não conhece é dono que ninguém enxerga: conta como sem dono.
    if (i.dono_id && porId.has(i.dono_id)) contagem.set(i.dono_id, (contagem.get(i.dono_id) ?? 0) + 1);
    else semDono++;
  }
  const porDono: FatiaDeDono[] = [...contagem.entries()]
    .map(([id, n]) => ({ pessoa: porId.get(id)!, n }))
    .sort((a, b) => b.n - a.n || a.pessoa!.nome.localeCompare(b.pessoa!.nome, 'pt-BR'));
  const total = ativas.length;
  const lider = porDono[0] ?? null;
  return {
    total, porDono, semDono, lider,
    pctLider: lider && total > 0 ? Math.round((lider.n / total) * 100) : 0,
    proximos: porDono.slice(1, 3),
  };
}

/* ------------------------------------------------------------------ */
/* Zumbis e cobertura de objetivo                                      */
/* ------------------------------------------------------------------ */

export interface Zumbi {
  iniciativa: Iniciativa;
  diasParado: number;
  /** Falso quando a iniciativa nem marco tem — o relógio corre por ela mesma. */
  temMarco: boolean;
}

/**
 * Iniciativas em execução sem marco movimentado há mais de 30 dias. Detecta
 * abandono silencioso: ninguém cancela, só para de mexer.
 */
export function zumbis(
  iniciativas: Iniciativa[], marcos: Marco[], hoje: Date = new Date(),
): Zumbi[] {
  const ultimoPorIniciativa = new Map<string, string>();
  for (const m of marcos) {
    if (!m.iniciativa_id) continue;
    const atual = ultimoPorIniciativa.get(m.iniciativa_id);
    if (!atual || m.updated_at > atual) ultimoPorIniciativa.set(m.iniciativa_id, m.updated_at);
  }

  const agora = hoje.getTime();
  const out: Zumbi[] = [];

  for (const i of iniciativas) {
    if (i.status !== STATUS_EM_EXECUCAO) continue;
    const marcado = ultimoPorIniciativa.get(i.id);
    const referencia = marcado ?? i.updated_at;
    const ts = Date.parse(referencia);
    if (Number.isNaN(ts)) continue;
    const diasParado = Math.floor((agora - ts) / DIA_MS);
    if (diasParado > DIAS_PARA_ZUMBI) {
      out.push({ iniciativa: i, diasParado, temMarco: marcado != null });
    }
  }

  return out.sort((a, b) => b.diasParado - a.diasParado);
}

export interface CoberturaObjetivos {
  orfaos: Objetivo[];
  comIniciativa: number;
  totalAtivos: number;
}

/** Objetivo ativo sem nenhuma iniciativa ativa é intenção, não plano. */
export function coberturaObjetivos(
  objetivos: Objetivo[], iniciativas: Iniciativa[],
): CoberturaObjetivos {
  const comAtiva = new Set(
    iniciativas.filter(iniciativaAtiva).map(i => i.objetivo_id).filter(Boolean) as string[],
  );
  const ativos = objetivos.filter(o => o.status === 'ativo');
  const orfaos = ativos.filter(o => !comAtiva.has(o.id));
  return {
    orfaos,
    comIniciativa: ativos.length - orfaos.length,
    totalAtivos: ativos.length,
  };
}

/* ------------------------------------------------------------------ */
/* Mix por vetor e origem                                              */
/* ------------------------------------------------------------------ */

export interface FatiaVetor {
  vetor: VetorIniciativa;
  iniciativas: number;
  impacto: number;
  /** Fração 0–1 do impacto total. */
  pct: number;
}

export interface MixPorVetor {
  fatias: FatiaVetor[];
  total: number;
  /** Fração do impacto em `evitar_perda`. */
  defensivoPct: number;
  /** Verdadeiro quando o portfólio só defende. */
  soDefensivo: boolean;
}

/** O portfólio cria valor ou só evita perda? */
export function mixPorVetor(iniciativas: Iniciativa[]): MixPorVetor {
  const ativas = iniciativas.filter(iniciativaAtiva);
  const acc = new Map<VetorIniciativa, { iniciativas: number; impacto: number }>();
  let total = 0;

  for (const i of ativas) {
    const valor = i.impacto_rs ?? 0;
    total += valor;
    const atual = acc.get(i.vetor) ?? { iniciativas: 0, impacto: 0 };
    atual.iniciativas++;
    atual.impacto += valor;
    acc.set(i.vetor, atual);
  }

  const fatias: FatiaVetor[] = [...acc.entries()]
    .map(([vetor, v]) => ({ vetor, ...v, pct: total === 0 ? 0 : v.impacto / total }))
    .sort((a, b) => b.impacto - a.impacto);

  const defensivoPct = fatias.find(f => f.vetor === 'evitar_perda')?.pct ?? 0;
  return { fatias, total, defensivoPct, soDefensivo: defensivoPct > LIMITE_DEFENSIVO };
}

export interface FatiaOrigem {
  fonte: FonteIniciativa;
  iniciativas: number;
  impacto: number;
}

export interface PortfolioPorOrigem {
  fatias: FatiaOrigem[];
  /** Agregado: nasceu de risco. */
  deRisco: { iniciativas: number; impacto: number };
  /** Agregado: nasceu de gap de KPI, maturidade ou fonte externa. */
  deOportunidade: { iniciativas: number; impacto: number };
}

/**
 * Por que as iniciativas nasceram. É eixo INDEPENDENTE de `vetor`: uma
 * iniciativa de `gap_kpi` pode perfeitamente ser `evitar_perda`, então o mix
 * por vetor não responde esta pergunta.
 */
export function portfolioPorOrigem(iniciativas: Iniciativa[]): PortfolioPorOrigem {
  const acc = new Map<FonteIniciativa, { iniciativas: number; impacto: number }>();
  const deRisco = { iniciativas: 0, impacto: 0 };
  const deOportunidade = { iniciativas: 0, impacto: 0 };

  for (const i of iniciativas) {
    const valor = i.impacto_rs ?? 0;
    const atual = acc.get(i.fonte) ?? { iniciativas: 0, impacto: 0 };
    atual.iniciativas++;
    atual.impacto += valor;
    acc.set(i.fonte, atual);

    const alvo = i.fonte === 'risco' ? deRisco : deOportunidade;
    alvo.iniciativas++;
    alvo.impacto += valor;
  }

  return {
    fatias: [...acc.entries()]
      .map(([fonte, v]) => ({ fonte, ...v }))
      .sort((a, b) => b.iniciativas - a.iniciativas),
    deRisco,
    deOportunidade,
  };
}

export interface CelulaFonteVetor {
  fonte: FonteIniciativa;
  vetor: VetorIniciativa;
  iniciativas: number;
}

/** Matriz origem × vetor. Existe para mostrar que os dois eixos não se derivam. */
export function fonteVsVetor(iniciativas: Iniciativa[]): CelulaFonteVetor[] {
  const acc = new Map<string, CelulaFonteVetor>();
  for (const i of iniciativas) {
    const chave = `${i.fonte}|${i.vetor}`;
    const atual = acc.get(chave) ?? { fonte: i.fonte, vetor: i.vetor, iniciativas: 0 };
    atual.iniciativas++;
    acc.set(chave, atual);
  }
  return [...acc.values()].sort((a, b) => b.iniciativas - a.iniciativas);
}

/* ------------------------------------------------------------------ */
/* Cobertura risco ↔ iniciativa                                        */
/* ------------------------------------------------------------------ */

export type EstadoTratamento =
  | 'sem_tratamento'
  | 'aceito'
  | 'em_tratamento'
  | 'tratamento_concluido';

/** Risco com id — a lista do app sempre traz, mas o tipo base não exige. */
type RiscoComId = RiskRecord & { id: string };

/**
 * Estado do tratamento de um risco, derivado — e OLHANDO ATRAVÉS DA AÇÃO.
 *
 * É o ponto que o plano original não previa: quando `acoes_risco.iniciativa_id`
 * está preenchido, a ação estar marcada não basta. O risco só está tratado
 * quando a INICIATIVA concluiu, porque é ela que carrega os marcos.
 *
 * Ação cancelada não conta nem a favor nem contra: some da avaliação. Se todas
 * foram canceladas, o risco volta a não ter tratamento.
 */
export function estadoTratamento(
  risco: Pick<RiskRecord, 'resposta'>,
  acoesDoRisco: readonly Pick<AcaoRisco, 'status' | 'iniciativa_id'>[],
  iniciativas: readonly Pick<Iniciativa, 'id' | 'status'>[],
): EstadoTratamento {
  if (risco.resposta === 'Aceitar') return 'aceito';

  const vivas = acoesDoRisco.filter(a => a.status !== 'cancelada');
  if (vivas.length === 0) return 'sem_tratamento';

  const porId = new Map(iniciativas.map(i => [i.id, i]));
  const todasConcluidas = vivas.every(a => (
    a.iniciativa_id
      ? porId.get(a.iniciativa_id)?.status === 'concluida'
      : a.status === 'concluida'
  ));

  return todasConcluidas ? 'tratamento_concluido' : 'em_tratamento';
}

/** Agrupa as ações por risco uma vez só, para não varrer a lista por risco. */
export function acoesPorRisco(acoes: AcaoRisco[]): Map<string, AcaoRisco[]> {
  const mapa = new Map<string, AcaoRisco[]>();
  for (const a of acoes) {
    if (!a.risco_id) continue;
    const lista = mapa.get(a.risco_id) ?? [];
    lista.push(a);
    mapa.set(a.risco_id, lista);
  }
  return mapa;
}

export interface RiscoComTratamento {
  risco: RiscoComId;
  estado: EstadoTratamento;
  acoes: AcaoRisco[];
}

/** Estado do tratamento de todos os riscos, de uma passada só. */
export function tratamentoDosRiscos(
  riscos: RiscoComId[], acoes: AcaoRisco[], iniciativas: Iniciativa[],
): RiscoComTratamento[] {
  const porRisco = acoesPorRisco(acoes);
  return riscos.map(risco => {
    const doRisco = porRisco.get(risco.id) ?? [];
    return { risco, estado: estadoTratamento(risco, doRisco, iniciativas), acoes: doRisco };
  });
}

/**
 * Riscos abertos sem nenhuma ação viva — e que não foram aceitos. É a regra de
 * "sem tratamento" da saúde do registro e do título da aba Riscos: uma conta
 * só, para o número do KPI e o da frase não discordarem.
 */
export function riscosSemTratamento(
  riscos: RiscoComId[], acoes: AcaoRisco[], iniciativas: Iniciativa[],
): RiscoComTratamento[] {
  return tratamentoDosRiscos(riscos, acoes, iniciativas).filter(t => (
    t.estado === 'sem_tratamento' && !SITUACOES_FINAIS.has(t.risco.situacao ?? '')
  ));
}

/**
 * Riscos cujo tratamento terminou mas que ninguém fechou ainda. É a fila de
 * trabalho do gestor: o sistema provou a entrega, falta a decisão de que a
 * ameaça de fato caiu.
 *
 * A linha em branco sai AQUI, e não em quem chama: linha sem descrição com ação
 * concluída existe no registro, e o contador que esqueceu de filtrar anunciava
 * 33 onde a fila tinha 23.
 */
export function prontosParaFechar(
  riscos: RiscoComId[], acoes: AcaoRisco[], iniciativas: Iniciativa[],
): RiscoComTratamento[] {
  return tratamentoDosRiscos(riscosMapeados(riscos), acoes, iniciativas)
    .filter(t => t.estado === 'tratamento_concluido'
      && !SITUACOES_FINAIS.has(t.risco.situacao ?? ''));
}

/* ------------------------------------------------------------------ */
/* Fila de decisão dos riscos                                          */
/* ------------------------------------------------------------------ */

/**
 * Os grupos da fila, na ordem em que pedem decisão. Cada risco mapeado cai em
 * UM só: `mitigado` primeiro (a decisão já foi tomada), depois `aceito`
 * (resposta é conviver — não há tratamento a cobrar), e só então o estado do
 * tratamento. Sem isso o mesmo risco apareceria em dois grupos e a soma da
 * fila não bateria com o título.
 */
export type GrupoFila = 'pronto_fechar' | 'sem_tratamento' | 'em_tratamento' | 'mitigado' | 'aceito';

export const GRUPOS_FILA: readonly GrupoFila[] = [
  'pronto_fechar', 'sem_tratamento', 'em_tratamento', 'mitigado', 'aceito',
];

export interface FilaDeRiscos {
  grupos: Record<GrupoFila, RiscoComTratamento[]>;
  /** Obsoletos e descartados: saíram do radar e não pedem decisão nenhuma. */
  encerrados: number;
}

/** Pontuação P × I do risco, ou null quando falta probabilidade ou impacto. */
function scoreDoRegistro(r: Pick<RiskRecord, 'probab' | 'impact'>): number | null {
  return computeScore(r);
}

/**
 * O grupo de UM risco, para quem precisa do estado risco a risco (a Análise).
 * `null` = encerrado (obsoleto ou descartado): saiu do radar, não tem grupo.
 */
export function grupoDaFila(t: RiscoComTratamento): GrupoFila | null {
  const situacao = t.risco.situacao ?? '';
  if (situacao === 'mitigado') return 'mitigado';
  if (SITUACOES_FINAIS.has(situacao)) return null;
  if (t.estado === 'aceito') return 'aceito';
  if (t.estado === 'tratamento_concluido') return 'pronto_fechar';
  return t.estado === 'sem_tratamento' ? 'sem_tratamento' : 'em_tratamento';
}

/**
 * Agrupa os riscos MAPEADOS pelo estado único da fila. Reusa as réguas que o
 * Painel já lê — `tratamentoDosRiscos`, via `estadoTratamento` — e por isso
 * `pronto_fechar` e `sem_tratamento` têm o mesmo tamanho de `prontosParaFechar`
 * e `riscosSemTratamento`. Dentro do grupo, o mais crítico primeiro; sem nota
 * por último (empate por nome, para a ordem não dançar a cada leitura).
 */
export function filaDeDecisao(
  riscos: RiscoComId[], acoes: AcaoRisco[], iniciativas: Iniciativa[],
): FilaDeRiscos {
  const grupos: Record<GrupoFila, RiscoComTratamento[]> = {
    pronto_fechar: [], sem_tratamento: [], em_tratamento: [], mitigado: [], aceito: [],
  };
  let encerrados = 0;
  for (const t of tratamentoDosRiscos(riscosMapeados(riscos), acoes, iniciativas)) {
    const grupo = grupoDaFila(t);
    if (grupo) grupos[grupo].push(t);
    else encerrados++;
  }
  const ordem = (a: RiscoComTratamento, b: RiscoComTratamento) => {
    const sa = scoreDoRegistro(a.risco);
    const sb = scoreDoRegistro(b.risco);
    if (sa == null && sb != null) return 1;
    if (sb == null && sa != null) return -1;
    if (sa != null && sb != null && sa !== sb) return sb - sa;
    return a.risco.risco.localeCompare(b.risco.risco, 'pt-BR');
  };
  for (const g of GRUPOS_FILA) grupos[g].sort(ordem);
  return { grupos, encerrados };
}

/** Quantas ações vivas o tratamento tem e quantas já estão entregues — a mesma conta de `estadoTratamento`. */
export function andamentoDoTratamento(
  acoesDoRisco: AcaoRisco[], iniciativas: Iniciativa[],
): { total: number; concluidas: number } {
  const vivas = acoesDoRisco.filter(a => a.status !== 'cancelada');
  const porId = new Map(iniciativas.map(i => [i.id, i]));
  const concluidas = vivas.filter(a => (
    a.iniciativa_id ? porId.get(a.iniciativa_id)?.status === 'concluida' : a.status === 'concluida'
  )).length;
  return { total: vivas.length, concluidas };
}

/**
 * Dono do risco: quem toca a ação viva (o dono da primeira ação com dono) ou,
 * na falta, o responsável escrito no cadastro. `null` = ninguém declarado.
 * `nomePorId` traduz `dono_id` em nome.
 */
export function donoDoRisco(
  risco: Pick<RiskRecord, 'responsavel'>,
  acoesDoRisco: AcaoRisco[],
  nomePorId: ReadonlyMap<string, string>,
): string | null {
  for (const a of acoesDoRisco) {
    if (a.status === 'cancelada' || !a.dono_id) continue;
    const nome = nomePorId.get(a.dono_id);
    if (nome) return nome;
  }
  const texto = (risco.responsavel ?? '').trim();
  return texto || null;
}

export interface FaltamDadosRiscos {
  /** Base da conta: riscos mapeados. */
  total: number;
  semNota: number;
  semResposta: number;
  semDono: number;
  semExposicao: number;
}

/** O que falta preencher nos riscos mapeados — contagens sobre a mesma base do título. */
export function faltamDadosDosRiscos(
  riscos: RiscoComId[], acoes: AcaoRisco[], nomePorId: ReadonlyMap<string, string>,
): FaltamDadosRiscos {
  const mapeados = riscosMapeados(riscos);
  const porRisco = acoesPorRisco(acoes);
  let semNota = 0, semResposta = 0, semDono = 0, semExposicao = 0;
  for (const r of mapeados) {
    if (scoreDoRegistro(r) == null) semNota++;
    if (!(r.resposta ?? '').trim()) semResposta++;
    if (!donoDoRisco(r, porRisco.get(r.id) ?? [], nomePorId)) semDono++;
    if (r.exposicao_rs == null) semExposicao++;
  }
  return { total: mapeados.length, semNota, semResposta, semDono, semExposicao };
}

/**
 * Riscos mitigados confirmados no ano — o número que vai ao comitê. Só conta
 * `mitigado`: `obsoleto` é ameaça que sumiu sozinha, não mérito de ninguém.
 */
export function riscosMitigados(riscos: RiscoComId[], ano: number): RiscoComId[] {
  const prefixo = `${ano}-`;
  return riscos.filter(r => r.situacao === 'mitigado' && (r.data_situacao ?? '').startsWith(prefixo));
}

/**
 * Riscos ainda em pé: nem mitigados, nem obsoletos, nem descartados.
 *
 * Genérica porque é um filtro: quem entrega `StoredRiskRecord[]` recebe
 * `StoredRiskRecord[]` de volta, com `id` e `version` intactos. Devolver o tipo
 * base obrigaria a tela a fazer um cast para reencontrar o que ela mesma passou.
 */
export function riscosAbertos<T extends RiscoComId>(riscos: T[]): T[] {
  return riscos.filter(r => !SITUACOES_FINAIS.has(r.situacao ?? ''));
}

export interface ExposicaoResidual {
  total: number;
  riscos: number;
  /** Abertos sem valor de exposição preenchido — o total mente por baixo. */
  semValor: number;
}

/**
 * Σ da exposição dos riscos ainda abertos. Saúde do registro de risco.
 * Só linha com descrição (`riscosMapeados`): a em branco não é risco, e
 * contá-la fazia o Painel falar em 60 riscos abertos onde há 45.
 */
export function exposicaoResidual(riscos: RiscoComId[]): ExposicaoResidual {
  const abertos = riscosAbertos(riscosMapeados(riscos));
  let total = 0;
  let semValor = 0;
  for (const r of abertos) {
    if (r.exposicao_rs == null) semValor++;
    total += r.exposicao_rs ?? 0;
  }
  return { total, riscos: abertos.length, semValor };
}

/** Riscos que uma iniciativa cobre hoje — derivado das ações que apontam para ela. */
export function riscosPorIniciativa(
  iniciativaId: string, acoes: AcaoRisco[], riscos: RiscoComId[],
): RiscoComId[] {
  const ids = new Set(
    acoes.filter(a => a.status !== 'cancelada' && a.iniciativa_id === iniciativaId && a.risco_id).map(a => a.risco_id as string),
  );
  return riscos.filter(r => ids.has(r.id));
}

export interface UsoDaPessoa {
  pessoa: Pessoa;
  objetivos: number;
  iniciativas: number;
  /**
   * Trabalho: mitigação de risco E tarefa livre, que são a mesma tabela desde
   * a unificação. Contar só as mitigações subnotificava o aviso de exclusão
   * justamente onde o estrago é silencioso — `tasks.dono_id` é `set null`,
   * então excluir a pessoa não falha, só tira o dono das tarefas dela.
   */
  trabalho: number;
  /** Soma dos três. Zero = ninguém depende dela; pode sair sem deixar buraco. */
  total: number;
}

/**
 * De quantas coisas cada pessoa é dona hoje.
 *
 * Serve a duas telas ao mesmo tempo: mostra a carga real de responsabilidade
 * (que não é a mesma coisa que dias de projeto) e diz o que se perde ao excluir
 * alguém — as três chaves são `set null`, então a exclusão não falha, ela
 * silenciosamente deixa itens sem dono.
 */
export function usoPorPessoa(
  pessoas: Pessoa[], objetivos: Objetivo[], iniciativas: Iniciativa[],
  trabalho: { dono_id: string | null }[],
): UsoDaPessoa[] {
  const conta = (id: string, lista: { dono_id: string | null }[]) =>
    lista.reduce((n, x) => n + (x.dono_id === id ? 1 : 0), 0);

  return pessoas.map(pessoa => {
    const o = conta(pessoa.id, objetivos);
    const i = conta(pessoa.id, iniciativas);
    const t = conta(pessoa.id, trabalho);
    return { pessoa, objetivos: o, iniciativas: i, trabalho: t, total: o + i + t };
  });
}

export interface ProgressoObjetivo {
  /** Última leitura do indicador, ou null quando ninguém mediu ainda. */
  atual: number | null;
  /** Data da última leitura. */
  data: string | null;
  /**
   * Fração do caminho entre baseline e meta já percorrida, de 0 a 1.
   * Null quando falta baseline, meta ou medição — ou quando os dois extremos
   * são iguais, caso em que não há caminho para medir.
   */
  pct: number | null;
  /** A leitura anterior, para dizer se o indicador melhorou ou piorou. */
  anterior: number | null;
  /**
   * `melhorou` | `piorou` | `estavel` comparando as duas últimas leituras na
   * direção da meta. Null com menos de duas medições.
   */
  tendencia: 'melhorou' | 'piorou' | 'estavel' | null;
  /** A série em ordem cronológica, para o sparkline. */
  serie: { data: string; valor: number }[];
}

/**
 * Quanto do caminho entre o ponto de partida e a meta o valor já andou, de 0 a
 * 1. A direção sai dos números: meta menor que o ponto de partida = descer é
 * melhorar, e a mesma conta serve aos dois sentidos. Null quando falta um dos
 * três ou quando partida e meta coincidem (não há caminho a medir).
 *
 * É a régua do objetivo e a do KR — uma conta só.
 */
export function fracaoDoCaminho(
  atual: number | null, baseline: number | null, meta: number | null,
): number | null {
  if (atual == null || baseline == null || meta == null || baseline === meta) return null;
  const bruto = (atual - baseline) / (meta - baseline);
  // Passar da meta não vira 130% de progresso, e regredir não vira negativo:
  // a barra mede o caminho andado, e caminho andado não passa de ponta a ponta.
  return Math.max(0, Math.min(1, bruto));
}

/**
 * Onde o objetivo está, segundo o que foi medido.
 *
 * A direção da melhora vem dos próprios números: quando a meta é MENOR que o
 * baseline (ruptura caindo de 8% para 3%), descer é melhorar. Não existe campo
 * "quanto menor melhor" — ele seria mais um dado para alguém preencher errado.
 */
export function progressoObjetivo(
  objetivo: Pick<Objetivo, 'id' | 'baseline' | 'meta'>, medicoes: Medicao[],
): ProgressoObjetivo {
  const serie = medicoes
    .filter(m => m.objetivo_id === objetivo.id && m.data != null && m.valor != null)
    .map(m => ({ data: m.data as string, valor: m.valor as number }))
    .sort((a, b) => a.data.localeCompare(b.data));
  return progressoDeSerie(serie, objetivo.baseline, objetivo.meta);
}

/** O mesmo progresso, sobre uma série já montada (a de um KR, por exemplo). */
export function progressoDeSerie(
  serie: { data: string; valor: number }[], baseline: number | null, meta: number | null,
): ProgressoObjetivo {
  const ultima = serie.length > 0 ? serie[serie.length - 1] : null;
  const penultima = serie.length > 1 ? serie[serie.length - 2] : null;
  const atual = ultima?.valor ?? null;
  const anterior = penultima?.valor ?? null;
  const pct = fracaoDoCaminho(atual, baseline, meta);

  let tendencia: ProgressoObjetivo['tendencia'] = null;
  if (atual != null && anterior != null) {
    if (atual === anterior) {
      tendencia = 'estavel';
    } else if (meta != null && baseline != null && meta < baseline) {
      tendencia = atual < anterior ? 'melhorou' : 'piorou';
    } else {
      tendencia = atual > anterior ? 'melhorou' : 'piorou';
    }
  }

  return { atual, data: ultima?.data ?? null, pct, anterior, tendencia, serie };
}

/**
 * Séries por KR, num passo só. Leitura com `kr_id` vai para o KR dela; leitura
 * sem `kr_id` (de antes dos KRs) vai para o PRIMEIRO KR do objetivo — o que
 * nasceu do indicador. `krs` chega na ordem do servidor (`position`), então o
 * primeiro da lista é o KR 1.
 */
export function leiturasPorKr(
  krs: Kr[], medicoes: Medicao[],
): Map<string, { data: string; valor: number }[]> {
  const series = new Map<string, { data: string; valor: number }[]>();
  const primeiroDoObjetivo = new Map<string, string>();
  for (const k of krs) {
    series.set(k.id, []);
    if (k.objetivo_id && !primeiroDoObjetivo.has(k.objetivo_id)) primeiroDoObjetivo.set(k.objetivo_id, k.id);
  }
  for (const m of medicoes) {
    if (m.data == null || m.valor == null) continue;
    const alvo = m.kr_id
      ? (series.has(m.kr_id) ? m.kr_id : null)
      : (m.objetivo_id ? primeiroDoObjetivo.get(m.objetivo_id) ?? null : null);
    if (alvo) series.get(alvo)!.push({ data: m.data, valor: m.valor });
  }
  for (const s of series.values()) s.sort((a, b) => a.data.localeCompare(b.data));
  return series;
}

/**
 * Onde o OBJETIVO está: é o KR 1 dele (o primeiro na ordem). É a linha da
 * lista, a tendência e o "pronto para atingir" de um objetivo só; os demais
 * KRs aparecem no detalhe, cada um com o seu ritmo. Sem KR, não há número.
 */
export function progressoPeloKr(
  objetivoId: string, krs: Kr[], series: Map<string, { data: string; valor: number }[]>,
): ProgressoObjetivo {
  const kr1 = krs.find(k => k.objetivo_id === objetivoId);
  if (!kr1) return progressoDeSerie([], null, null);
  return progressoDeSerie(series.get(kr1.id) ?? [], kr1.baseline, kr1.meta);
}

/* ------------------------------------------------------------------ */
/* Saúde da cadeia: objetivo → iniciativa → risco → trabalho           */
/*                                                                     */
/* Uma função por pergunta do Painel. Elas existem porque cada camada  */
/* só sabia se contar dentro da própria aba: "quantas iniciativas      */
/* concluí" vivia dentro do card de um objetivo, "quantos objetivos    */
/* atingi" não vivia em lugar nenhum, e o trabalho não chegava ao      */
/* Painel. Nenhuma delas normaliza status por conta própria — a régua  */
/* é a mesma que a tela usa.                                           */
/* ------------------------------------------------------------------ */

export interface SaudeObjetivos {
  total: number;
  ativos: number;
  /** O número que responde "quantos objetivos eu alcancei". */
  atingidos: number;
  abandonados: number;
  /**
   * Ativos cuja série já cobriu todo o caminho entre baseline e meta.
   *
   * É a mesma doutrina do "prontos para fechar" do risco: o sistema prova que
   * a meta foi alcançada, mas quem declara `atingido` é o gestor. Nada aqui
   * muda status sozinho.
   */
  prontosParaAtingir: Objetivo[];
  /** Ativos sem KR — objetivo sem número vira opinião no fim do trimestre. */
  semIndicador: number;
  /** Ativos com KR e nenhuma leitura em nenhum deles: não dá para dizer se anda. */
  semMedicao: number;
}

/**
 * Sobre os KRs: o objetivo tem número quando tem KR, foi medido quando algum
 * KR tem leitura, e está pronto para declarar atingido quando TODOS os KRs
 * cobriram o caminho — um KR na meta e outro parado não é objetivo alcançado.
 */
export function saudeObjetivos(objetivos: Objetivo[], medicoes: Medicao[], krs: Kr[]): SaudeObjetivos {
  const ativos = objetivos.filter(o => o.status === 'ativo');
  const series = leiturasPorKr(krs, medicoes);
  const prontosParaAtingir: Objetivo[] = [];
  let semIndicador = 0;
  let semMedicao = 0;

  for (const o of ativos) {
    const dele = krs.filter(k => k.objetivo_id === o.id);
    if (dele.length === 0) { semIndicador++; continue; }
    const progressos = dele.map(k => progressoDeSerie(series.get(k.id) ?? [], k.baseline, k.meta));
    if (progressos.every(p => p.serie.length === 0)) semMedicao++;
    if (progressos.every(p => p.pct === 1)) prontosParaAtingir.push(o);
  }

  return {
    total: objetivos.length,
    ativos: ativos.length,
    atingidos: objetivos.filter(o => o.status === 'atingido').length,
    abandonados: objetivos.filter(o => o.status === 'abandonado').length,
    prontosParaAtingir,
    semIndicador,
    semMedicao,
  };
}

export interface SaudeIniciativas {
  total: number;
  /** Contagem por status, na ordem do ciclo de vida — não na de frequência. */
  porStatus: { status: StatusIniciativa; n: number }[];
  /** O número que responde "quantas iniciativas foram concluídas". */
  concluidas: number;
  ativas: number;
  /** Ativas sem nenhum marco. A regra do servidor barra novas, não as antigas. */
  semMarco: Iniciativa[];
  /** Ativas com pelo menos um marco vencido e não entregue. */
  atrasadas: Iniciativa[];
}

export function saudeIniciativas(
  iniciativas: Iniciativa[], marcos: Marco[], hoje: Date = new Date(),
): SaudeIniciativas {
  const limite = hojeISO(hoje);
  const marcosPorIniciativa = new Map<string, Marco[]>();
  for (const m of marcos) {
    if (!m.iniciativa_id) continue;
    const lista = marcosPorIniciativa.get(m.iniciativa_id) ?? [];
    lista.push(m);
    marcosPorIniciativa.set(m.iniciativa_id, lista);
  }

  const semMarco: Iniciativa[] = [];
  const atrasadas: Iniciativa[] = [];
  for (const i of iniciativas) {
    if (!iniciativaAtiva(i)) continue;
    const meus = marcosPorIniciativa.get(i.id) ?? [];
    if (meus.length === 0) {
      semMarco.push(i);
      continue;
    }
    const venceu = meus.some(m => (
      m.status !== 'cancelado'
      && m.status !== 'entregue'
      && !!(m.data_plano_atual ?? m.data_plano_original)
      && (m.data_plano_atual ?? m.data_plano_original as string) < limite
    ));
    if (venceu) atrasadas.push(i);
  }

  const contagem = new Map<StatusIniciativa, number>();
  for (const i of iniciativas) contagem.set(i.status, (contagem.get(i.status) ?? 0) + 1);
  // A ordem é a do ciclo de vida, e o "sem status" fecha a fila: uma barra
  // empilhada só se lê como progresso se os segmentos estiverem em ordem.
  const ordem: StatusIniciativa[] = [...STATUS_INICIATIVA, ''];

  return {
    total: iniciativas.length,
    porStatus: ordem
      .filter(s => (contagem.get(s) ?? 0) > 0)
      .map(status => ({ status, n: contagem.get(status) as number })),
    concluidas: contagem.get('concluida') ?? 0,
    ativas: iniciativas.filter(iniciativaAtiva).length,
    semMarco,
    atrasadas,
  };
}

/** Faixas de criticidade, da pior para a melhor. `null` fecha, como toda ausência. */
const ORDEM_TIER: TierKind[] = ['critico', 'alto', 'medio', 'baixo', 'null'];

/**
 * Riscos mapeados: as linhas COM descrição. Linha em branco é como se
 * adiciona um risco, não é risco.
 *
 * Uma função só porque a pergunta "quantos riscos eu mapeei" aparece no
 * Painel, nas lacunas, no Sankey e no detalhe do objetivo — era o mesmo
 * `filter` copiado em três lugares, e a quarta cópia seria a que diverge.
 * Genérica pelo mesmo motivo de `riscosAbertos`: é filtro, devolve o tipo que
 * recebeu.
 */
export function riscosMapeados<T extends Pick<RiskRecord, 'risco'>>(riscos: T[]): T[] {
  return riscos.filter(r => r.risco.trim());
}

export interface SaudeRiscos {
  /** Riscos com descrição. Linha em branco não é risco mapeado. */
  total: number;
  /** Linhas em branco no registro — contá-las como risco infla o número. */
  semDescricao: number;
  /**
   * Quantos riscos em cada faixa de criticidade — a resposta a "qual a
   * gravidade deles". Sai de `computeScore`/`scoreTier`, as mesmas funções da
   * tabela e do heatmap: uma segunda régua de faixa aqui daria dois números
   * para a mesma pergunta.
   */
  porTier: { tier: TierKind; n: number }[];
  abertos: number;
  mitigadosNoAno: number;
  obsoletos: number;
  descartados: number;
  /** Abertos sem nenhuma ação viva — e que não foram aceitos. */
  semTratamento: number;
  prontosParaFechar: number;
}

export function saudeRiscos(
  riscos: RiscoComId[], acoes: AcaoRisco[], iniciativas: Iniciativa[], ano: number,
): SaudeRiscos {
  /*
   * Linha em branco não é risco mapeado. O registro aceita linha vazia — é
   * assim que se adiciona uma —, e contá-la infla justamente o número que
   * responde "quantos riscos eu mapeei". É a MESMA régua da aba Registro e da
   * Análise (`records.filter(r => r.risco)`); duas contagens diferentes para a
   * mesma pergunta em duas telas é como se perde a confiança nas duas.
   */
  const mapeados = riscosMapeados(riscos);
  const semDescricao = riscos.length - mapeados.length;

  const contagem = new Map<TierKind, number>();
  for (const r of mapeados) {
    const t = scoreTier(computeScore(r));
    contagem.set(t, (contagem.get(t) ?? 0) + 1);
  }

  const semTratamento = riscosSemTratamento(mapeados, acoes, iniciativas).length;

  return {
    total: mapeados.length,
    semDescricao,
    porTier: ORDEM_TIER
      .filter(t => (contagem.get(t) ?? 0) > 0)
      .map(tier => ({ tier, n: contagem.get(tier) as number })),
    abertos: riscosAbertos(mapeados).length,
    mitigadosNoAno: riscosMitigados(mapeados, ano).length,
    obsoletos: mapeados.filter(r => r.situacao === 'obsoleto').length,
    descartados: mapeados.filter(r => r.situacao === 'descartado').length,
    semTratamento,
    prontosParaFechar: prontosParaFechar(mapeados, acoes, iniciativas).length,
  };
}

/**
 * O trabalho como o quadro o conhece: mitigação de risco e tarefa livre são a
 * mesma tabela, distinguidas por `risco_id`. O tipo pede só o que a conta usa —
 * assim o Painel pode somar sem arrastar anexo, versão e detalhes junto.
 */
export interface TrabalhoParaSaude {
  id: string;
  status: string;
  prazo: string | null;
  risco_id: string | null;
  dono_id: string | null;
  /** 'rotina' = controle contínuo: não tem prazo e nunca atrasa. */
  triagem: string;
}

/** Status do quadro, na ordem do fluxo. 'Cancelada' fecha: é saída, não etapa. */
const ORDEM_STATUS_TRABALHO = ['A fazer', 'Em andamento', 'Concluída', 'Cancelada'];

export interface SaudeTrabalho {
  total: number;
  porStatus: { status: string; n: number }[];
  aFazer: number;
  emAndamento: number;
  /** O número que responde "quantas ações/tarefas foram concluídas". */
  concluidas: number;
  canceladas: number;
  /** Prazo vencido e trabalho ainda aberto. Rotina nunca entra. */
  atrasadas: number;
  /** Mitigações: `risco_id` preenchido. */
  deRisco: number;
  livres: number;
  /** Abertas sem dono — ninguém responde por elas. */
  semDono: number;
  /** Abertas sem prazo combinado. Rotina fica de fora: para ela a ausência é a regra. */
  semPrazo: number;
}

export function saudeTrabalho(
  trabalho: TrabalhoParaSaude[], hoje: string = hojeISO(),
): SaudeTrabalho {
  const contagem = new Map<string, number>();
  let atrasadas = 0;
  let semDono = 0;
  let deRisco = 0;
  let semPrazo = 0;

  for (const t of trabalho) {
    const norm = normTaskStatus(t.status);
    contagem.set(norm, (contagem.get(norm) ?? 0) + 1);
    if (t.risco_id) deRisco++;
    const aberta = norm !== 'Concluída' && norm !== 'Cancelada';
    if (!aberta) continue;
    if (!t.dono_id) semDono++;
    if (t.triagem !== 'rotina' && !t.prazo) semPrazo++;
    if (t.triagem !== 'rotina' && !!t.prazo && t.prazo < hoje) atrasadas++;
  }

  // Status fora do vocabulário conhecido não some da barra: ficam no fim, na
  // ordem em que apareceram, senão o total da legenda não bate com o do tile.
  const extras = [...contagem.keys()].filter(s => !ORDEM_STATUS_TRABALHO.includes(s));

  return {
    total: trabalho.length,
    porStatus: [...ORDEM_STATUS_TRABALHO, ...extras]
      .filter(s => (contagem.get(s) ?? 0) > 0)
      .map(status => ({ status, n: contagem.get(status) as number })),
    aFazer: contagem.get('A fazer') ?? 0,
    emAndamento: contagem.get('Em andamento') ?? 0,
    concluidas: contagem.get('Concluída') ?? 0,
    canceladas: contagem.get('Cancelada') ?? 0,
    atrasadas,
    deRisco,
    livres: trabalho.length - deRisco,
    semDono,
    semPrazo,
  };
}

/**
 * Quantas das abertas SEM dono mitigam risco CRÍTICO (criticidade acima de 14,
 * a mesma faixa de `scoreTier`). É o recorte que dá o título da aba Tarefas —
 * "10 mitigações de risco crítico não têm dono" —, e usa a mesma régua de
 * "sem dono" de `saudeTrabalho`: `dono_id` nulo, trabalho aberto.
 *
 * `scoreDoRisco` devolve P × I do risco, ou null quando não há nota (ou o
 * risco foi excluído): sem nota não é crítico.
 */
export function semDonoEmRiscoCritico(
  trabalho: readonly TrabalhoParaSaude[],
  scoreDoRisco: (riscoId: string) => number | null,
): number {
  let n = 0;
  for (const t of trabalho) {
    const norm = normTaskStatus(t.status);
    if (norm === 'Concluída' || norm === 'Cancelada') continue;
    if (t.dono_id || !t.risco_id) continue;
    if (scoreTier(scoreDoRisco(t.risco_id)) === 'critico') n++;
  }
  return n;
}

/* ------------------------------------------------------------------ */
/* Risco ↔ objetivo: derivado, nunca declarado                         */
/* ------------------------------------------------------------------ */

/**
 * Riscos que ameaçam um objetivo — pelo caminho que já existe:
 * objetivo ← iniciativa ← ação ← risco.
 *
 * Derivado de propósito. Um `objetivo_id` no próprio risco criaria um segundo
 * caminho para o mesmo fato, e quando os dois discordassem ninguém saberia
 * qual vale. Ação cancelada não liga nada: mitigação abandonada não sustenta
 * objetivo.
 */
export function riscosPorObjetivo<T extends RiscoComId>(
  objetivoId: string, iniciativas: Iniciativa[], acoes: AcaoRisco[], riscos: T[],
): T[] {
  const doObjetivo = new Set(
    iniciativas.filter(i => i.objetivo_id === objetivoId).map(i => i.id),
  );
  if (doObjetivo.size === 0) return [];
  const ids = new Set(
    acoes
      .filter(a => a.status !== 'cancelada'
        && a.risco_id
        && a.iniciativa_id
        && doObjetivo.has(a.iniciativa_id))
      .map(a => a.risco_id as string),
  );
  return riscos.filter(r => ids.has(r.id));
}

/**
 * Riscos abertos que não chegam a objetivo nenhum por caminho nenhum.
 *
 * É a lacuna que a derivação deixa à mostra: uma mitigação autônoma trata o
 * risco, mas não diz que resultado de negócio ela protege. Risco com resposta
 * "Aceitar" fica de fora — dele não se cobra tratamento, então também não se
 * cobra objetivo.
 */
export function riscosSemObjetivo<T extends RiscoComId>(
  riscos: T[], acoes: AcaoRisco[], iniciativas: Iniciativa[],
): T[] {
  const comObjetivo = new Set(
    iniciativas.filter(i => i.objetivo_id).map(i => i.id),
  );
  const sustentam = new Set(
    acoes
      .filter(a => a.status !== 'cancelada'
        && a.risco_id
        && a.iniciativa_id
        && comObjetivo.has(a.iniciativa_id))
      .map(a => a.risco_id as string),
  );
  return riscosAbertos(riscos)
    .filter(r => r.resposta !== 'Aceitar' && !sustentam.has(r.id));
}

/**
 * Onde cada ameaça a um objetivo está. Quatro estados, não os cinco de
 * `SituacaoRisco` nem os quatro de `EstadoTratamento`: é a resposta a "o que
 * ainda ameaça", e para ela tratamento concluído mas não fechado continua
 * ameaçando.
 */
export type EstadoAmeaca = 'neutralizado' | 'em_tratamento' | 'sem_tratamento' | 'aceito';

/**
 * O estado da ameaça de UM risco. Separado de `ameacasDoObjetivo` porque a
 * tradução é a regra — mitigado confirmado neutraliza; tratamento concluído
 * sem fechamento continua em tratamento — e ela precisa ser testável sozinha:
 * pelo caminho do objetivo, `sem_tratamento` não chega a acontecer, já que a
 * ação que liga o risco ao objetivo é, ela mesma, uma ação viva.
 */
export function estadoDaAmeaca(
  risco: Pick<RiskRecord, 'resposta' | 'situacao'>,
  acoesDoRisco: AcaoRisco[],
  iniciativas: Iniciativa[],
): EstadoAmeaca {
  if (risco.situacao === 'mitigado') return 'neutralizado';
  const t = estadoTratamento(risco, acoesDoRisco, iniciativas);
  return t === 'tratamento_concluido' ? 'em_tratamento' : t;
}

export interface AmeacaDoObjetivo<T> {
  risco: T;
  estado: EstadoAmeaca;
  score: number | null;
}

export interface AmeacasDoObjetivo<T> {
  /** Por score, do mais grave ao sem nota. */
  itens: AmeacaDoObjetivo<T>[];
  neutralizados: number;
  emTratamento: number;
  semTratamento: number;
  aceitos: number;
  total: number;
}

/**
 * Riscos que ameaçam um objetivo, cada um com o estado da ameaça.
 *
 * O caminho é o de `riscosPorObjetivo` — derivado, e ação cancelada não liga.
 * Neutralizado é SÓ o mitigado confirmado (`situacao === 'mitigado'`): a
 * iniciativa ter concluído prova a entrega, não que a ameaça caiu, e quem
 * declara isso é o gestor, como em `prontosParaFechar`. Até lá o risco conta
 * como em tratamento.
 *
 * Obsoleto e descartado saem da conta: não ameaçam nem foram neutralizados
 * por ninguém. Linha sem descrição sai pela régua de `riscosMapeados`.
 */
export function ameacasDoObjetivo<T extends RiscoComId>(
  objetivoId: string, iniciativas: Iniciativa[], acoes: AcaoRisco[], riscos: T[],
): AmeacasDoObjetivo<T> {
  const candidatos = riscosMapeados(riscosPorObjetivo(objetivoId, iniciativas, acoes, riscos))
    .filter(r => r.situacao !== 'obsoleto' && r.situacao !== 'descartado');
  const porRisco = acoesPorRisco(acoes);

  const itens: AmeacaDoObjetivo<T>[] = candidatos.map(risco => ({
    risco,
    estado: estadoDaAmeaca(risco, porRisco.get(risco.id) ?? [], iniciativas),
    score: computeScore(risco),
  }));

  // Mais grave primeiro; sem nota fecha a fila, como toda ausência. O empate
  // vai pelo texto para a lista não trocar de ordem entre duas leituras.
  itens.sort((a, b) => {
    if (a.score !== b.score) {
      if (a.score == null) return 1;
      if (b.score == null) return -1;
      return b.score - a.score;
    }
    return a.risco.risco.localeCompare(b.risco.risco, 'pt-BR');
  });

  return { itens, ...contarAmeacas(itens) };
}

export interface ContagemAmeacas {
  neutralizados: number;
  emTratamento: number;
  semTratamento: number;
  aceitos: number;
  total: number;
}

function contarAmeacas(itens: { estado: EstadoAmeaca }[]): ContagemAmeacas {
  const c: ContagemAmeacas = { neutralizados: 0, emTratamento: 0, semTratamento: 0, aceitos: 0, total: 0 };
  for (const { estado } of itens) {
    c.total++;
    if (estado === 'neutralizado') c.neutralizados++;
    else if (estado === 'em_tratamento') c.emTratamento++;
    else if (estado === 'sem_tratamento') c.semTratamento++;
    else c.aceitos++;
  }
  return c;
}

/**
 * Soma das ameaças de vários objetivos, contando cada risco UMA vez.
 *
 * O mesmo risco pode ameaçar dois objetivos (duas iniciativas o tratam), mas
 * o estado dele é um só — somar as contagens de cada objetivo contaria o
 * mesmo risco duas vezes no total do topo da tela.
 */
export function ameacasSomadas<T extends { id: string }>(
  listas: AmeacasDoObjetivo<T>[],
): ContagemAmeacas {
  const porId = new Map<string, { estado: EstadoAmeaca }>();
  for (const lista of listas) {
    for (const item of lista.itens) {
      if (!porId.has(item.risco.id)) porId.set(item.risco.id, item);
    }
  }
  return contarAmeacas([...porId.values()]);
}

/* ------------------------------------------------------------------ */
/* Cadeia quebrada: todo elo solto num lugar só                        */
/* ------------------------------------------------------------------ */

export type ChaveLacuna =
  | 'objetivo_sem_iniciativa'
  | 'iniciativa_sem_objetivo'
  | 'iniciativa_sem_marco'
  | 'iniciativa_parada'
  | 'risco_sem_tratamento'
  | 'risco_sem_objetivo'
  | 'trabalho_sem_dono'
  | 'trabalho_atrasado';

export interface Lacuna {
  chave: ChaveLacuna;
  n: number;
  /**
   * Ids dos itens, na ordem de exibição. Só os ids: quem sabe transformar um
   * id em nome legível é a tela, e este arquivo não conhece rótulo nem cor.
   */
  ids: string[];
}

export interface EntradaCadeia {
  objetivos: Objetivo[];
  iniciativas: Iniciativa[];
  marcos: Marco[];
  riscos: RiscoComId[];
  acoes: AcaoRisco[];
  trabalho: TrabalhoParaSaude[];
  hoje?: Date;
}

/**
 * Onde a cadeia objetivo → iniciativa → risco → trabalho está rompida.
 *
 * Devolve as oito lacunas SEMPRE, inclusive as zeradas: a tela precisa poder
 * dizer "este elo está inteiro" com a mesma autoridade com que diz o contrário.
 */
export function cadeiaQuebrada(e: EntradaCadeia): Lacuna[] {
  const hoje = e.hoje ?? new Date();
  const hojeStr = hojeISO(hoje);

  const cobertura = coberturaObjetivos(e.objetivos, e.iniciativas);
  const saudeIni = saudeIniciativas(e.iniciativas, e.marcos, hoje);
  const parados = zumbis(e.iniciativas, e.marcos, hoje);
  // Linha em branco não é risco — é como se adiciona um. A mesma régua de
  // `saudeRiscos`, do Registro e da Análise; contá-la aqui fazia a lista de
  // atenção cobrar tratamento de uma linha que ninguém escreveu ainda.
  const mapeados = riscosMapeados(e.riscos);
  const semTratamento = riscosSemTratamento(mapeados, e.acoes, e.iniciativas).map(t => t.risco.id);
  // Risco sem ação nenhuma também não chega a objetivo — mas o elo que falta é
  // o tratamento, e ele já está cobrado ali. Nas duas lacunas, o mesmo risco
  // virava dois elos soltos no total do Painel.
  const jaCobrados = new Set(semTratamento);
  const semObjetivo = riscosSemObjetivo(mapeados, e.acoes, e.iniciativas)
    .map(r => r.id).filter(id => !jaCobrados.has(id));

  const abertas = e.trabalho.filter(t => {
    const norm = normTaskStatus(t.status);
    return norm !== 'Concluída' && norm !== 'Cancelada';
  });

  const lacuna = (chave: ChaveLacuna, ids: string[]): Lacuna => ({ chave, n: ids.length, ids });

  return [
    lacuna('objetivo_sem_iniciativa', cobertura.orfaos.map(o => o.id)),
    lacuna('iniciativa_sem_objetivo', e.iniciativas.filter(i => !i.objetivo_id).map(i => i.id)),
    lacuna('iniciativa_sem_marco', saudeIni.semMarco.map(i => i.id)),
    lacuna('iniciativa_parada', parados.map(z => z.iniciativa.id)),
    lacuna('risco_sem_tratamento', semTratamento),
    lacuna('risco_sem_objetivo', semObjetivo),
    lacuna('trabalho_sem_dono', abertas.filter(t => !t.dono_id).map(t => t.id)),
    lacuna('trabalho_atrasado', abertas
      .filter(t => t.triagem !== 'rotina' && !!t.prazo && t.prazo < hojeStr)
      .map(t => t.id)),
  ];
}

/* ------------------------------------------------------------------ */
/* Fluxo da cadeia: o que o Sankey desenha                             */
/* ------------------------------------------------------------------ */

export type CamadaCadeia = 'objetivo' | 'iniciativa' | 'risco' | 'trabalho';

export interface PontaSolta {
  /** Quantos itens desta ponta não se ligam à camada vizinha. */
  n: number;
  /**
   * Lacuna que explica a ponta solta. Nula quando estar solto é legítimo —
   * tarefa livre não é elo partido, e iniciativa que nasceu de oportunidade
   * não tem por que cobrir risco nenhum.
   */
  chave: ChaveLacuna | null;
}

export interface EloDoFluxo {
  de: CamadaCadeia;
  para: CamadaCadeia;
  /** Itens de `para` ligados a algum item de `de`. É a espessura da faixa. */
  ligados: number;
  /** Itens de `de` sem nada em `para`. */
  soltosDe: PontaSolta[];
  /** Itens de `para` sem nada em `de`. */
  soltosPara: PontaSolta[];
}

export interface NoDoFluxo {
  camada: CamadaCadeia;
  total: number;
}

export interface FluxoDaCadeia {
  /** As quatro camadas, na ordem da jornada. */
  nos: NoDoFluxo[];
  /** Os três elos entre camadas vizinhas. */
  elos: EloDoFluxo[];
}

/**
 * O que liga cada camada à seguinte, e o que sobra solto em cada ponta.
 *
 * É a base do Sankey do Painel, e vive aqui porque métrica não mora em
 * componente. As pontas soltas reusam `cadeiaQuebrada`: um elo partido no
 * desenho é a MESMA lacuna da lista de atenção, com o mesmo número — duas
 * contas diferentes para o mesmo buraco é como se perde a confiança nas
 * duas. Risco só entra se tem descrição (a régua de `saudeRiscos`).
 *
 * Risco sem tratamento aparece uma vez só, na ponta risco → trabalho. Na
 * ponta iniciativa → risco fica o que TEM trabalho mas por mitigação
 * autônoma. As duas lacunas já nascem separadas em `cadeiaQuebrada`, então o
 * número do desenho é o da lista e o do recorte que o clique abre.
 */
export function fluxoDaCadeia(
  e: EntradaCadeia,
  opcoes: { objetivosForaDaConta?: Set<string> } = {},
): FluxoDaCadeia {
  const fora = opcoes.objetivosForaDaConta ?? new Set<string>();
  const objetivos = e.objetivos.filter(o => !fora.has(o.id));
  const lacunas = cadeiaQuebrada(e);
  const n = (c: ChaveLacuna) => {
    const l = lacunas.find(x => x.chave === c);
    if (!l) return 0;
    return c === 'objetivo_sem_iniciativa' ? l.ids.filter(id => !fora.has(id)).length : l.n;
  };

  const objetivosIds = new Set(objetivos.map(o => o.id));
  const iniciativasIds = new Set(e.iniciativas.map(i => i.id));
  const mapeados = riscosMapeados(e.riscos);
  const riscosIds = new Set(mapeados.map(r => r.id));
  const vivas = e.acoes.filter(a => a.status !== 'cancelada' && a.risco_id);

  const iniciativasComObjetivo = e.iniciativas
    .filter(i => i.objetivo_id && objetivosIds.has(i.objetivo_id)).length;

  const riscosCobertos = new Set(
    vivas.filter(a => a.iniciativa_id && iniciativasIds.has(a.iniciativa_id)).map(a => a.risco_id as string),
  );
  const iniciativasComRisco = new Set(vivas.filter(a => a.iniciativa_id).map(a => a.iniciativa_id as string));

  const trabalhoDeRisco = e.trabalho.filter(t => t.risco_id && riscosIds.has(t.risco_id)).length;
  const trabalhoLivre = e.trabalho.filter(t => !t.risco_id).length;

  return {
    nos: [
      { camada: 'objetivo', total: objetivos.length },
      { camada: 'iniciativa', total: e.iniciativas.length },
      { camada: 'risco', total: mapeados.length },
      { camada: 'trabalho', total: e.trabalho.length },
    ],
    elos: [
      {
        de: 'objetivo', para: 'iniciativa', ligados: iniciativasComObjetivo,
        soltosDe: [{ n: n('objetivo_sem_iniciativa'), chave: 'objetivo_sem_iniciativa' }],
        soltosPara: [{ n: n('iniciativa_sem_objetivo'), chave: 'iniciativa_sem_objetivo' }],
      },
      {
        de: 'iniciativa', para: 'risco', ligados: mapeados.filter(r => riscosCobertos.has(r.id)).length,
        soltosDe: [{ n: e.iniciativas.filter(i => !iniciativasComRisco.has(i.id)).length, chave: null }],
        soltosPara: [{ n: n('risco_sem_objetivo'), chave: 'risco_sem_objetivo' }],
      },
      {
        de: 'risco', para: 'trabalho', ligados: trabalhoDeRisco,
        soltosDe: [{ n: n('risco_sem_tratamento'), chave: 'risco_sem_tratamento' }],
        soltosPara: [{ n: trabalhoLivre, chave: null }],
      },
    ],
  };
}
