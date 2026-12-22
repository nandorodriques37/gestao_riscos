import { ROTULO_TIER, type TierKind } from '../../lib/calculations';
import { buildDonutGradient } from '../../lib/donut';
import type { LinhaRisco } from '../../lib/linhasDeRisco';
import { FAIXAS } from './analise';

interface CriticidadeDonutProps {
  linhas: LinhaRisco[];
  /** A faixa clicada, se foi aqui que se clicou. */
  ativa: TierKind | null;
  onFaixa: (tier: TierKind) => void;
}

/** Quanto do que tem nota está em cada faixa. */
export function CriticidadeDonut({ linhas, ativa, onFaixa }: CriticidadeDonutProps) {
  const total = linhas.filter(l => l.score != null).length;
  const faixas = FAIXAS.filter(t => t !== 'null').map(tier => {
    const n = linhas.filter(l => l.tier === tier).length;
    return { tier, n, pct: total ? Math.round((n / total) * 100) : 0 };
  });
  const maior = faixas.reduce((a, b) => (b.n > a.n ? b : a));

  return (
    <div className="card card-col">
      <div className="section-title">
        {total ? `${maior.pct}% dos avaliados são ${ROTULO_TIER[maior.tier].toLowerCase()}s` : 'Ainda não há criticidade calculada'}
      </div>
      <div className="section-subtitle">{total} {total === 1 ? 'risco avaliado' : 'riscos avaliados'} · clique num nível para ver os nomes</div>
      <div className="donut-row" style={{ flex: 1 }}>
        {/* Anel de 14px: 150 de diâmetro externo, 122 de furo. */}
        <div className="donut" style={{ width: 150, height: 150, background: buildDonutGradient(faixas.map(f => ({ cor: `--tier-${f.tier}`, count: f.n })), total) }}>
          <div className="donut-center" style={{ width: 122, height: 122 }}>
            <div className="donut-center-value">{total}</div>
            <div className="donut-center-label">{total === 1 ? 'risco' : 'riscos'}</div>
          </div>
        </div>
        <div className="legend-col">
          {faixas.map(f => (
            <button
              key={f.tier} type="button" className={`legend-item${ativa === f.tier ? ' active' : ''}`}
              aria-pressed={ativa === f.tier} onClick={() => onFaixa(f.tier)}
            >
              <span className="legend-swatch" data-tier={f.tier} />
              <span className="legend-label">{ROTULO_TIER[f.tier]}</span>
              <span className="legend-count">{f.n}</span>
              <span className="legend-pct">{f.pct}%</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
