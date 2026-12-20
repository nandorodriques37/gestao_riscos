// O Plano: objetivo → resultado-chave (KR) → iniciativa.
//
// Duas perguntas, duas famílias de função pura:
//
// 1. "O KR está andando?" — `ritmoDoKr`. A confiança é CALCULADA, nunca
//    declarada: compara onde o número está (última leitura) com onde deveria
//    estar hoje, numa linha reta do ponto de partida à meta, no prazo.
// 2. "O que no plano não fecha?" — `revisaoDoPlano`. Pinos por regra fixa,
//    cada um com o elo que falta e quem o resolve.
//
// Como o resto de `lib/`, nada aqui conhece rótulo, cor nem aba: devolve
// chaves e ids, e a tela traduz.
import type { Iniciativa, Kr, Medicao, Objetivo } from '../types';
import { diasEntre, fracaoDoCaminho, hojeISO } from './portfolioMetrics';

/** Sem leitura por mais que isto, o KR ganha o selo de leitura vencida. */
export const DIAS_LEITURA_VENCIDA = 45;

/** Até quantos pontos (de 100) atrás da trilha o KR ainda é "Atenção". */
export const PONTOS_ATENCAO = 15;

/**
 * - `ritmo`: andou o esperado ou mais.
 * - `atencao`: até `PONTOS_ATENCAO` pontos atrás da trilha.
 * - `risco`: mais que isso.
 * - `sem_leitura`: o KR tem régua, mas ninguém mediu.
 * - `vaga`: falta o que mede, o ponto de partida, a meta ou o prazo.
 */
export type ConfiancaKr = 'ritmo' | 'atencao' | 'risco' | 'sem_leitura' | 'vaga';
export const CONFIANCAS_KR: readonly ConfiancaKr[] = ['ritmo', 'atencao', 'risco', 'sem_leitura', 'vaga'];

/** O que falta para o KR ter régua. `caminho`: partida igual à meta. */
export type FaltaNoKr = 'titulo' | 'partida' | 'meta' | 'caminho' | 'prazo';

export interface Leitura {
  data: string;
  valor: number;
}

export interface RitmoKr {
  confianca: ConfiancaKr;
  /** Vazio quando o KR tem régua completa. */
  faltam: FaltaNoKr[];
  /** Série em ordem cronológica. */
  serie: Leitura[];
  atual: number | null;
  data: string | null;
  /** Caminho andado, 0 a 1 (`fracaoDoCaminho`). */
  pct: number | null;
  /** Caminho que a trilha pedia hoje, 0 a 1. */
  esperado: number | null;
  /** O número onde a trilha pedia hoje — o traço na barra. */
  valorEsperado: number | null;
  /** Pontos (de 100) atrás da trilha; negativo = adiantado. */
  atraso: number | null;
  /** Dias desde a última leitura. */
  diasSemLeitura: number | null;
  leituraVencida: boolean;
  /** Sai dos números: meta menor que a partida = descer é melhorar. */
  direcao: 'subir' | 'descer' | null;
}

/* ------------------------------------------------------------------ */
/* Leituras                                                            */
/* ------------------------------------------------------------------ */

/**
 * Séries por KR, num passo só. Leitura com `kr_id` vai para o KR dela; leitura
 * sem `kr_id` (de antes dos KRs, ou gravada pela tela que ainda só conhece o
 * objetivo) vai para o PRIMEIRO KR do objetivo — o que nasceu do indicador.
 * `krs` chega na ordem do servidor (`position`), então o primeiro da lista é o
 * KR 1.
 */
export function leiturasPorKr(krs: Kr[], medicoes: Medicao[]): Map<string, Leitura[]> {
  const series = new Map<string, Leitura[]>();
  const primeiroDoObjetivo = new Map<string, string>();
  const existe = new Set<string>();
  for (const k of krs) {
    series.set(k.id, []);
    existe.add(k.id);
    if (k.objetivo_id && !primeiroDoObjetivo.has(k.objetivo_id)) primeiroDoObjetivo.set(k.objetivo_id, k.id);
  }
  for (const m of medicoes) {
    if (m.data == null || m.valor == null) continue;
    const alvo = m.kr_id
      ? (existe.has(m.kr_id) ? m.kr_id : null)
      : (m.objetivo_id ? primeiroDoObjetivo.get(m.objetivo_id) ?? null : null);
    if (alvo) series.get(alvo)!.push({ data: m.data, valor: m.valor });
  }
  for (const s of series.values()) s.sort((a, b) => a.data.localeCompare(b.data));
  return series;
}

/* ------------------------------------------------------------------ */
/* Ritmo                                                               */
/* ------------------------------------------------------------------ */

function vazio(t: string | null | undefined): boolean {
  return t == null || t.trim() === '';
}

export function faltamNoKr(kr: Pick<Kr, 'titulo' | 'baseline' | 'meta' | 'prazo'>): FaltaNoKr[] {
  const faltam: FaltaNoKr[] = [];
  if (vazio(kr.titulo)) faltam.push('titulo');
  if (kr.baseline == null) faltam.push('partida');
  if (kr.meta == null) faltam.push('meta');
  if (kr.baseline != null && kr.meta != null && kr.baseline === kr.meta) faltam.push('caminho');
  if (!kr.prazo) faltam.push('prazo');
  return faltam;
}

/** Folga de arredondamento: 0,1 ponto não separa "no ritmo" de "atenção". */
const FOLGA = 1e-6;

/**
 * Onde o KR está contra a trilha esperada.
 *
 * A trilha é uma linha reta do ponto de partida (`inicio`, ou a primeira
 * leitura quando o KR não diz a data) à meta, no prazo. "Esperado" é quanto
 * dela o tempo já cobriu HOJE — por isso uma leitura antiga cobra o atraso de
 * hoje: o número parado há três meses está, de fato, três meses atrás.
 */
export function ritmoDoKr(
  kr: Pick<Kr, 'titulo' | 'baseline' | 'meta' | 'inicio' | 'prazo'>,
  serie: Leitura[],
  hoje: string = hojeISO(),
): RitmoKr {
  const faltam = faltamNoKr(kr);
  const ultima = serie.length > 0 ? serie[serie.length - 1] : null;
  const atual = ultima?.valor ?? null;
  const pct = fracaoDoCaminho(atual, kr.baseline, kr.meta);
  const direcao = kr.baseline != null && kr.meta != null && kr.baseline !== kr.meta
    ? (kr.meta < kr.baseline ? 'descer' : 'subir')
    : null;
  const diasSemLeitura = ultima ? diasEntre(ultima.data, hoje) : null;
  const leituraVencida = diasSemLeitura != null && diasSemLeitura > DIAS_LEITURA_VENCIDA;

  let esperado: number | null = null;
  const inicio = kr.inicio ?? serie[0]?.data ?? null;
  if (inicio && kr.prazo) {
    const total = diasEntre(inicio, kr.prazo);
    const andado = diasEntre(inicio, hoje);
    if (total != null && andado != null) {
      esperado = total <= 0 ? 1 : Math.max(0, Math.min(1, andado / total));
    }
  }
  const valorEsperado = esperado != null && kr.baseline != null && kr.meta != null
    ? kr.baseline + (kr.meta - kr.baseline) * esperado
    : null;
  const atraso = esperado != null && pct != null ? (esperado - pct) * 100 : null;

  let confianca: ConfiancaKr;
  if (faltam.length > 0) confianca = 'vaga';
  else if (!ultima || pct == null) confianca = 'sem_leitura';
  else if (pct >= 1 - FOLGA || atraso == null || atraso <= FOLGA) confianca = 'ritmo';
  else if (atraso <= PONTOS_ATENCAO + FOLGA) confianca = 'atencao';
  else confianca = 'risco';

  return {
    confianca, faltam, serie, atual, data: ultima?.data ?? null, pct, esperado, valorEsperado,
    atraso, diasSemLeitura, leituraVencida, direcao,
  };
}

/** Quantos KRs em cada estado — a faixa "Confiança dos N KRs". */
export function contarConfianca(ritmos: Iterable<Pick<RitmoKr, 'confianca'>>): Record<ConfiancaKr, number> {
  const n: Record<ConfiancaKr, number> = { ritmo: 0, atencao: 0, risco: 0, sem_leitura: 0, vaga: 0 };
  for (const r of ritmos) n[r.confianca]++;
  return n;
}

/** KRs dos objetivos ativos, com o ritmo de cada um, na ordem do servidor. */
export function ritmosDoPlano(
  objetivos: Objetivo[], krs: Kr[], medicoes: Medicao[], hoje: string = hojeISO(),
): Map<string, RitmoKr> {
  const ativos = new Set(objetivos.filter(o => o.status === 'ativo').map(o => o.id));
  const series = leiturasPorKr(krs, medicoes);
  const out = new Map<string, RitmoKr>();
  for (const k of krs) {
    if (!k.objetivo_id || !ativos.has(k.objetivo_id)) continue;
    out.set(k.id, ritmoDoKr(k, series.get(k.id) ?? [], hoje));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Revisão do plano                                                    */
/* ------------------------------------------------------------------ */

/** A ordem é a da pauta: primeiro o que impede medir, por último o dono. */
export type TipoPino = 'meta_vaga' | 'lacuna' | 'vinculo_fraco' | 'leitura' | 'datas' | 'dono';
export const TIPOS_PINO: readonly TipoPino[] = ['meta_vaga', 'lacuna', 'vinculo_fraco', 'leitura', 'datas', 'dono'];

export type MotivoPino =
  | 'sem_kr'                  // meta_vaga · objetivo sem KR
  | 'kr_incompleto'           // meta_vaga · KR sem título, partida, meta ou prazo
  | 'kr_sem_iniciativa'       // lacuna · nenhuma iniciativa aberta move o KR
  | 'objetivo_sem_iniciativa' // lacuna · objetivo sem KR e sem iniciativa aberta
  | 'nao_move_kr'             // vinculo_fraco · iniciativa sem KR
  | 'kr_de_outro_objetivo'    // vinculo_fraco · o KR é de outro objetivo
  | 'sem_leitura'             // leitura · KR com régua e nenhuma leitura
  | 'leitura_vencida'         // leitura · última leitura há mais de 45 dias
  | 'fim_vencido'             // datas · fim planejado já passou
  | 'fim_antes_do_inicio'     // datas
  | 'aprovada_sem_comecar'    // datas · aprovada, com início já passado
  | 'sem_dono';               // dono · objetivo sem responsável

export interface PinoRevisao {
  tipo: TipoPino;
  motivo: MotivoPino;
  camada: 'objetivo' | 'kr' | 'iniciativa';
  /** Id do registro da camada. */
  id: string;
  /** Objetivo a que o pino pertence, para agrupar a pauta. */
  objetivo_id: string | null;
  /** Em `kr_incompleto`: o que falta. */
  faltam?: FaltaNoKr[];
  /** Em `leitura_vencida`: dias sem leitura. Em `fim_vencido`: dias de atraso. */
  dias?: number;
}

export interface EntradaPlano {
  objetivos: Objetivo[];
  krs: Kr[];
  medicoes: Medicao[];
  iniciativas: Iniciativa[];
}

/** Iniciativa que ainda pode mover alguma coisa. Backlog conta: é plano. */
export function iniciativaAberta(i: Pick<Iniciativa, 'status'>): boolean {
  return i.status !== 'concluida' && i.status !== 'cancelada';
}

/** Fim que vale: o replanejado, ou o original quando ninguém replanejou. */
export function fimDaIniciativa(i: Pick<Iniciativa, 'fim_plano_atual' | 'fim_plano_original'>): string | null {
  return i.fim_plano_atual ?? i.fim_plano_original ?? null;
}

/**
 * Os pontos do plano que não fecham, por regra fixa — nenhum julgamento de
 * IA. Recalculados a cada mudança; cada pino diz o que falta e onde.
 *
 * Escopo: objetivos ATIVOS e seus KRs; iniciativas ABERTAS de qualquer
 * objetivo (uma iniciativa viva com data vencida é problema mesmo que o
 * objetivo já tenha fechado).
 *
 * KR com meta vaga não ganha pino de leitura: sem régua, medir não decide
 * nada, e o pino que resolve é "Completar KR".
 */
export function revisaoDoPlano(e: EntradaPlano, hoje: string = hojeISO()): PinoRevisao[] {
  const pinos: PinoRevisao[] = [];
  const ativos = e.objetivos.filter(o => o.status === 'ativo');
  const krPorId = new Map(e.krs.map(k => [k.id, k]));
  const abertas = e.iniciativas.filter(iniciativaAberta);
  const ritmos = ritmosDoPlano(e.objetivos, e.krs, e.medicoes, hoje);

  // Quem move cada KR: só a iniciativa aberta do PRÓPRIO objetivo do KR.
  const movem = new Map<string, number>();
  for (const i of abertas) {
    const kr = i.kr_id ? krPorId.get(i.kr_id) : undefined;
    if (kr && kr.objetivo_id === i.objetivo_id) movem.set(kr.id, (movem.get(kr.id) ?? 0) + 1);
  }

  for (const o of ativos) {
    const dosKrs = e.krs.filter(k => k.objetivo_id === o.id);
    if (dosKrs.length === 0) {
      pinos.push({ tipo: 'meta_vaga', motivo: 'sem_kr', camada: 'objetivo', id: o.id, objetivo_id: o.id });
      if (!abertas.some(i => i.objetivo_id === o.id)) {
        pinos.push({ tipo: 'lacuna', motivo: 'objetivo_sem_iniciativa', camada: 'objetivo', id: o.id, objetivo_id: o.id });
      }
    }
    for (const k of dosKrs) {
      const r = ritmos.get(k.id);
      if (r && r.faltam.length > 0) {
        pinos.push({ tipo: 'meta_vaga', motivo: 'kr_incompleto', camada: 'kr', id: k.id, objetivo_id: o.id, faltam: r.faltam });
      }
      if (!movem.has(k.id)) {
        pinos.push({ tipo: 'lacuna', motivo: 'kr_sem_iniciativa', camada: 'kr', id: k.id, objetivo_id: o.id });
      }
      if (r && r.faltam.length === 0) {
        if (r.serie.length === 0) {
          pinos.push({ tipo: 'leitura', motivo: 'sem_leitura', camada: 'kr', id: k.id, objetivo_id: o.id });
        } else if (r.leituraVencida) {
          pinos.push({
            tipo: 'leitura', motivo: 'leitura_vencida', camada: 'kr', id: k.id, objetivo_id: o.id,
            dias: r.diasSemLeitura ?? undefined,
          });
        }
      }
    }
    if (!o.dono_id) pinos.push({ tipo: 'dono', motivo: 'sem_dono', camada: 'objetivo', id: o.id, objetivo_id: o.id });
  }

  for (const i of abertas) {
    const base = { camada: 'iniciativa' as const, id: i.id, objetivo_id: i.objetivo_id };
    const kr = i.kr_id ? krPorId.get(i.kr_id) : undefined;
    if (!kr) pinos.push({ ...base, tipo: 'vinculo_fraco', motivo: 'nao_move_kr' });
    else if (kr.objetivo_id !== i.objetivo_id) pinos.push({ ...base, tipo: 'vinculo_fraco', motivo: 'kr_de_outro_objetivo' });

    const fim = fimDaIniciativa(i);
    const atrasoFim = fim ? diasEntre(fim, hoje) : null;
    if (atrasoFim != null && atrasoFim > 0) pinos.push({ ...base, tipo: 'datas', motivo: 'fim_vencido', dias: atrasoFim });
    if (fim && i.inicio && fim < i.inicio) pinos.push({ ...base, tipo: 'datas', motivo: 'fim_antes_do_inicio' });
    if (i.status === 'aprovada' && i.inicio && i.inicio < hoje) {
      pinos.push({ ...base, tipo: 'datas', motivo: 'aprovada_sem_comecar' });
    }
  }

  const ordem = new Map(TIPOS_PINO.map((t, n) => [t, n]));
  return pinos.sort((a, b) => ordem.get(a.tipo)! - ordem.get(b.tipo)!);
}

/** Pinos por tipo, na ordem da pauta. */
export function pinosPorTipo(pinos: PinoRevisao[]): Map<TipoPino, PinoRevisao[]> {
  const out = new Map<TipoPino, PinoRevisao[]>(TIPOS_PINO.map(t => [t, []]));
  for (const p of pinos) out.get(p.tipo)!.push(p);
  return out;
}
