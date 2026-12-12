import type { TierKind } from '../../lib/calculations';
import { ROTULO_TIER } from '../../lib/calculations';

/**
 * Criticidade do risco: quatro barras de altura crescente numa cor só (roxo),
 * com a PALAVRA ao lado — Baixo (≤4), Médio (5–9), Alto (10–14), Crítico (>14).
 * As faixas e a fórmula não mudam (`scoreTier`); aqui só a apresentação. O
 * `data-tier` continua no elemento, e é ele que o CSS lê.
 *
 * `valor` é a pontuação (P × I), quando se quer o número junto da palavra.
 */
export function Criticidade({ tier, valor }: { tier: TierKind; valor?: string | number }) {
  const rotulo = ROTULO_TIER[tier];
  return (
    <span className="tier-chip criticidade" data-tier={tier}>
      <span className="tier-dot" aria-hidden="true" />
      {valor != null && <span className="criticidade-valor tabular">{valor}</span>}
      <span className="criticidade-palavra">{rotulo}</span>
    </span>
  );
}
