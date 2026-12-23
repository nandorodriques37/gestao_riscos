import type { RiskRecord } from '../types.js';

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** score (risco inerente) = probab × impact; null se probab ou impact ausente. */
export function computeScore(r: Pick<RiskRecord, 'probab' | 'impact'>): number | null {
  if (r.probab == null || r.impact == null) return null;
  return r.probab * r.impact;
}

/** prioriz = impacto2 / esforco + gravidade; null se esforco ausente/zero ou impacto2/gravidade ausentes. */
export function computePrioriz(r: Pick<RiskRecord, 'esforco' | 'impacto2' | 'gravidade'>): number | null {
  if (r.esforco == null || r.esforco === 0 || r.impacto2 == null || r.gravidade == null) return null;
  return r.impacto2 / r.esforco + r.gravidade;
}

export function normStatus(status: string | null | undefined): string {
  if (!status) return 'Não iniciado';
  const u = status.toUpperCase();
  if (u.includes('ANDAMENTO')) return 'Em andamento';
  if (u.includes('CONCLU')) return 'Concluído';
  return status;
}

export type TierKind = 'baixo' | 'medio' | 'alto' | 'critico' | 'null';

/** Nome de cada faixa. Fonte única: quem tem a nota passa por `scoreTier`. */
export const ROTULO_TIER: Record<TierKind, string> = {
  critico: 'Crítico',
  alto: 'Alto',
  medio: 'Médio',
  baixo: 'Baixo',
  null: 'Sem nota',
};

/** Faixa de criticidade do score: ≤4 baixo · 5–9 médio · 10–14 alto · >14 crítico. */
export function scoreTier(score: number | null): TierKind {
  if (score == null) return 'null';
  if (score <= 4) return 'baixo';
  if (score <= 9) return 'medio';
  if (score <= 14) return 'alto';
  return 'critico';
}

/** Faixa de priorização: ≥6 crítico · ≥4.5 alto · ≥3 médio · <3 baixo. */
export function priorizTier(p: number | null): TierKind {
  if (p == null) return 'null';
  if (p >= 6) return 'critico';
  if (p >= 4.5) return 'alto';
  if (p >= 3) return 'medio';
  return 'baixo';
}

/**
 * Papel de uma etiqueta — não a cor dela.
 *
 * Eram sete nomes de cor ('slate', 'blue', 'purple'…), e nome de cor num tipo
 * é o que produz sete pastéis na mesma faixa de saturação sem hierarquia
 * nenhuma: quem escreve não precisa justificar por que aquele estado é roxo.
 * São quatro papéis, e só três recebem croma — `neutro` é texto sobre
 * hairline. Quem resolve a cor é o CSS, por `data-badge`.
 */
export type BadgeKind = 'neutro' | 'atencao' | 'ok' | 'risco';

/**
 * Resposta ao risco. "Mitigar" é a resposta padrão e aparece em quase toda
 * linha — pintá-la repetia o mesmo pill dez vezes seguidas sem acrescentar
 * informação nenhuma, e por isso nem vira etiqueta (ver `Resposta.tsx`).
 * A exceção é o que merece o olho: evitar é ameaça; aceitar e transferir são
 * escolhas que alguém precisa sustentar, e ficam em atenção.
 */
export function respostaKind(v: string): BadgeKind {
  if (v === 'Evitar') return 'risco';
  if (v === 'Aceitar' || v === 'Transferir') return 'atencao';
  return 'neutro';
}
