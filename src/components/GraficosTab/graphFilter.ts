import type { AcaoRisco, GraphFilter, RiskRecord } from '../../types';
import { computeScore, criticidadeLabel } from '../../lib/calculations';
import { ROTULO_GRUPO } from '../../lib/filaRiscosUi';
import type { GrupoFila } from '../../lib/portfolioMetrics';

/** Um risco mapeado com o que a Análise precisa dele. */
export interface LinhaAnalise {
  risco: RiskRecord & { id: string };
  score: number | null;
  /** Grupo da Fila de decisão; `null` = encerrado (obsoleto ou descartado). */
  grupo: GrupoFila | null;
  acoes: AcaoRisco[];
}

export const SEM_RECURSO = 'Sem recurso definido';

export function recursoDoRisco(r: Pick<RiskRecord, 'recurso'>): string {
  return r.recurso?.trim() || SEM_RECURSO;
}

export function matchGraphFilter(linha: LinhaAnalise, gf: GraphFilter): boolean {
  if (!gf) return true;
  const rec = linha.risco;
  switch (gf.type) {
    case 'categoria': return rec.categoria === gf.value;
    case 'area': return rec.area === gf.value;
    case 'rotina': return rec.rotina === gf.value;
    case 'recurso': return recursoDoRisco(rec) === gf.value;
    case 'tratamento': return linha.grupo != null && ROTULO_GRUPO[linha.grupo] === gf.value;
    case 'criticidade': return criticidadeLabel(computeScore(rec)) === gf.value;
    case 'heat': return rec.probab === gf.prob && rec.impact === gf.imp;
    default: return true;
  }
}

const GRAPH_FILTER_NAMES: Record<string, string> = {
  categoria: 'Categoria', area: 'Área', rotina: 'Rotina', recurso: 'Recurso', tratamento: 'Tratamento', criticidade: 'Criticidade',
};

export function graphFilterLabel(gf: GraphFilter): string {
  if (!gf) return '';
  if (gf.type === 'heat') return `Probabilidade ${gf.prob} × Impacto ${gf.imp}`;
  return `${GRAPH_FILTER_NAMES[gf.type] || gf.type}: ${gf.value}`;
}
