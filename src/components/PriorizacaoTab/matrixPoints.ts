import type { Quadrant } from '../../types';
import type { ActionableItem } from './actionable';
import { priorizTier, round2, type TierKind } from '../../lib/calculations';
import { formatarNota } from '../../lib/portfolioLabels';
import { quadrantOf } from './quadrant';

export interface MembroDoPonto {
  rankIndex: number;
  num: number;
  rotulo: string;
}

export interface MatrixPoint {
  /** O membro mais bem colocado no ranking: é quem dá número, cor e nome à bolha. */
  rankIndex: number;
  num: number;
  /** Todos os que caem exatamente no mesmo (esforço, impacto), do melhor ao pior. */
  membros: MembroDoPonto[];
  /** Quantos itens a bolha esconde; 1 = bolha simples, sem selo de contagem. */
  contagem: number;
  xPct: number;
  yPct: number;
  size: number;
  tier: TierKind;
  tooltip: string;
  /** O nome, para o rótulo direto ao lado das primeiras bolhas. */
  rotulo: string;
  isSelected: boolean;
  dimmed: boolean;
}

/** Margem do gráfico: o 0 não existe na escala 1–5, mas o 1 não pode colar na borda. */
export const MARGEM_PCT = 7;
/** Posições dos eixos 1–5 em %, de uma só régua: os pontos e os ticks leem a mesma conta. */
export const posicaoNoEixo = (valor: number) => MARGEM_PCT + (valor / 5) * (100 - 2 * MARGEM_PCT);
export const TICKS_EIXO = [1, 2, 3, 4, 5] as const;
/** Limite alto/baixo (esforço e impacto): 2,5 cai exatamente a 50%. */
export const LIMITE_QUADRANTE = 2.5;

/**
 * Dispersão real: cada (esforço, impacto) é UM ponto. Itens no mesmo ponto
 * viram uma bolha com contagem — espalhá-los radialmente (o que havia) mentia
 * sobre a posição, que é justamente o que o eixo diz. Seleção e destaque
 * valem para a bolha se valem para qualquer membro dela.
 */
export function buildMatrixPoints(
  ranked: ActionableItem[],
  selectedRanks: number[] | null,
  selectedQuadrant: Quadrant | null,
): MatrixPoint[] {
  const grupos = new Map<string, number[]>();
  ranked.forEach((x, ri) => {
    const chave = `${x.item.esforco}|${x.item.impacto2}`;
    const g = grupos.get(chave);
    if (g) g.push(ri); else grupos.set(chave, [ri]);
  });

  const sel = selectedRanks ? new Set(selectedRanks) : null;
  return [...grupos.values()].map(indices => {
    const lider = indices[0];
    const x = ranked[lider];
    const esforco = x.item.esforco as number;
    const impacto2 = x.item.impacto2 as number;
    const gravidade = Math.max(...indices.map(i => ranked[i].item.gravidade as number));
    const membros = indices.map(i => ({ rankIndex: i, num: i + 1, rotulo: ranked[i].item.rotulo || '(sem descrição)' }));
    const noPonto = sel != null && indices.some(i => sel.has(i));
    const quadDim = selectedQuadrant != null && quadrantOf(esforco, impacto2) !== selectedQuadrant;
    const rotuloLider = membros[0].rotulo;
    return {
      rankIndex: lider,
      num: lider + 1,
      membros,
      contagem: indices.length,
      xPct: posicaoNoEixo(esforco),
      yPct: 100 - posicaoNoEixo(impacto2),
      size: 22 + gravidade * 3.6,
      tier: priorizTier(x.prioriz),
      tooltip: indices.length === 1
        ? `${rotuloLider} — Priorização ${formatarNota(x.prioriz)}`
        : `${indices.length} no mesmo ponto (esforço ${formatarNota(esforco)}, impacto ${formatarNota(impacto2)}): ${membros.map(m => m.rotulo).join('; ')}`,
      rotulo: indices.length === 1 ? rotuloLider : `${rotuloLider} +${indices.length - 1}`,
      isSelected: noPonto,
      dimmed: (sel != null && !noPonto) || quadDim,
    };
  });
}

/** Quantas bolhas levam o nome escrito embaixo, sem precisar da lista. */
export const ROTULOS_DIRETOS = 6;

/**
 * Rótulos que cabem: das primeiras bolhas (e da que está sob o mouse), na
 * ordem do ranking, tirando a que cairia em cima de um rótulo já colocado —
 * duas bolhas na mesma altura e a menos de um rótulo de distância brigariam
 * pelo mesmo pedaço de tela. A perdedora continua com o nome no hover.
 */
export function rotulosQueCabem(points: MatrixPoint[], hoverRank: number | null): MatrixPoint[] {
  const doHover = (pt: MatrixPoint) => hoverRank != null && pt.membros.some(m => m.rankIndex === hoverRank);
  const candidatos = points
    .filter(pt => !pt.dimmed && (pt.num <= ROTULOS_DIRETOS || doHover(pt)))
    .sort((a, b) => (doHover(b) ? 1 : 0) - (doHover(a) ? 1 : 0) || a.num - b.num);
  const colocados: MatrixPoint[] = [];
  for (const pt of candidatos) {
    const briga = colocados.some(o => Math.abs(o.xPct - pt.xPct) < 16 && Math.abs(o.yPct - pt.yPct) < 9);
    if (!briga) colocados.push(pt);
  }
  return colocados;
}

export interface RankedListItem {
  rankIndex: number;
  num: number;
  quadrant: Quadrant;
  acoes: string;
  esforco: number | null;
  impacto2: number | null;
  gravidade: number | null;
  prioriz: number;
  tier: TierKind;
}

export function buildRankedList(ranked: ActionableItem[]): RankedListItem[] {
  return ranked.map((x, ri) => ({
    rankIndex: ri,
    num: ri + 1,
    quadrant: quadrantOf(x.item.esforco as number, x.item.impacto2 as number),
    acoes: x.item.rotulo || '(sem descrição)',
    esforco: x.item.esforco,
    impacto2: x.item.impacto2,
    gravidade: x.item.gravidade,
    prioriz: round2(x.prioriz),
    tier: priorizTier(x.prioriz),
  }));
}
