import type { RiskRecord } from '../../types';
import { computeScore, round1, barTier, type TierKind } from '../../lib/calculations';
import { GRUPOS_FILA, type GrupoFila } from '../../lib/portfolioMetrics';
import { recursoDoRisco, SEM_RECURSO, type LinhaAnalise } from './graphFilter';

export interface ScoreBar {
  name: string;
  score: number;
  count: number;
  pct: number;
  tier: TierKind;
  meta: string;
}

export function buildScoreBars(records: RiskRecord[], field: 'categoria' | 'area' | 'rotina'): ScoreBar[] {
  const agg: Record<string, { sum: number; count: number }> = {};
  records.forEach(r => {
    const key = r[field];
    if (!key) return;
    const sc = computeScore(r);
    if (sc == null) return;
    if (!agg[key]) agg[key] = { sum: 0, count: 0 };
    agg[key].sum += sc;
    agg[key].count += 1;
  });
  const raw = Object.entries(agg)
    .map(([name, v]) => ({ name, sum: v.sum, count: v.count }))
    .sort((a, b) => b.sum - a.sum);
  const maxSum = Math.max(...raw.map(b => b.sum), 1);
  return raw.map(b => ({
    name: b.name,
    score: round1(b.sum),
    count: b.count,
    pct: Math.max(2, (b.sum / maxSum) * 100),
    tier: barTier(b.sum / maxSum),
    meta: `${b.count} ${b.count > 1 ? 'riscos' : 'risco'}`,
  }));
}

export interface RecursoBar {
  name: string;
  /** Riscos sem recurso no cadastro: lacuna, não recurso. Fica por último. */
  semRecurso: boolean;
  total: number;
  wrapPct: number;
  /** Só os grupos com risco, na ordem da Fila. */
  partes: { grupo: GrupoFila; n: number; pct: number }[];
}

/** Riscos por recurso, divididos pelo estado do tratamento. Encerrado fica de fora, como na Fila. */
export function buildRecursoBars(linhas: LinhaAnalise[]): RecursoBar[] {
  const porRecurso = new Map<string, Map<GrupoFila, number>>();
  for (const l of linhas) {
    if (!l.grupo) continue;
    const nome = recursoDoRisco(l.risco);
    const grupos = porRecurso.get(nome) ?? new Map<GrupoFila, number>();
    grupos.set(l.grupo, (grupos.get(l.grupo) ?? 0) + 1);
    porRecurso.set(nome, grupos);
  }
  const bruto = [...porRecurso].map(([name, grupos]) => ({
    name, grupos, semRecurso: name === SEM_RECURSO, total: [...grupos.values()].reduce((a, b) => a + b, 0),
  }));
  const maior = Math.max(1, ...bruto.map(b => b.total));
  return bruto
    .sort((a, b) => (
      Number(a.semRecurso) - Number(b.semRecurso) || b.total - a.total || a.name.localeCompare(b.name, 'pt-BR')
    ))
    .map(({ name, grupos, semRecurso, total }) => ({
      name, semRecurso, total,
      wrapPct: Math.max(5, (total / maior) * 100),
      partes: GRUPOS_FILA
        .filter(g => grupos.has(g))
        .map(g => ({ grupo: g, n: grupos.get(g)!, pct: (grupos.get(g)! / total) * 100 })),
    }));
}
