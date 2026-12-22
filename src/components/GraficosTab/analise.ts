// As contas da Análise: onde os riscos se concentram. Conta RISCOS por faixa de
// criticidade, nunca soma nota — quem está sem nota também aparece.
import { ROTULO_TIER, type TierKind } from '../../lib/calculations';
import type { LinhaRisco } from '../../lib/linhasDeRisco';

export const FAIXAS: readonly TierKind[] = ['critico', 'alto', 'medio', 'baixo', 'null'];

export type CampoDaAnalise = 'area' | 'categoria' | 'rotina' | 'recurso';
/** O nome do campo e como se chama quem o tem em branco. */
export const CAMPO: Record<CampoDaAnalise, { rotulo: string; vazio: string }> = {
  area: { rotulo: 'Área', vazio: 'Sem área' },
  categoria: { rotulo: 'Categoria', vazio: 'Sem categoria' },
  rotina: { rotulo: 'Rotina', vazio: 'Sem rotina' },
  recurso: { rotulo: 'Recurso', vazio: 'Sem recurso definido' },
};

const valorDe = (l: LinhaRisco, campo: CampoDaAnalise) => (l.risco[campo] ?? '').trim();

export interface Barra {
  /** O valor do campo; vazio = em branco. */
  valor: string;
  nome: string;
  total: number;
  faixas: Record<TierKind, number>;
}

/** Uma barra por valor, da maior para a menor. O campo em branco é lacuna, não um grupo: vai por último. */
export function barrasPor(linhas: readonly LinhaRisco[], campo: CampoDaAnalise): Barra[] {
  const por = new Map<string, Barra>();
  for (const l of linhas) {
    const valor = valorDe(l, campo);
    const b = por.get(valor) ?? {
      valor, nome: valor || CAMPO[campo].vazio, total: 0, faixas: { critico: 0, alto: 0, medio: 0, baixo: 0, null: 0 },
    };
    b.total++;
    b.faixas[l.tier]++;
    por.set(valor, b);
  }
  return [...por.values()].sort((a, b) => Number(!a.valor) - Number(!b.valor)
    || b.total - a.total || b.faixas.critico - a.faixas.critico || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Quem mais concentra risco, na primeira divisão que separa alguém: filtrado por
 * uma área, dizer que ela tem 25 dos 25 não informa.
 */
export function quemConcentra(divisoes: readonly Barra[][], total: number): Barra | undefined {
  return divisoes.map(d => d[0]).find(b => b && b.valor !== '' && b.total < total);
}

/** O que foi clicado num gráfico: uma barra, uma faixa da rosca ou uma célula do mapa. */
export type Clique =
  | { tipo: CampoDaAnalise; valor: string }
  | { tipo: 'criticidade'; valor: TierKind }
  | { tipo: 'celula'; probab: number; impact: number };

export function noClique(l: LinhaRisco, c: Clique): boolean {
  if (c.tipo === 'celula') return l.risco.probab === c.probab && l.risco.impact === c.impact;
  if (c.tipo === 'criticidade') return l.tier === c.valor;
  return valorDe(l, c.tipo) === c.valor;
}

export function nomeDoClique(c: Clique): string {
  if (c.tipo === 'celula') return `Probabilidade ${c.probab} × Impacto ${c.impact}`;
  if (c.tipo === 'criticidade') return `Criticidade ${ROTULO_TIER[c.valor]}`;
  return c.valor ? `${CAMPO[c.tipo].rotulo} ${c.valor}` : CAMPO[c.tipo].vazio;
}
