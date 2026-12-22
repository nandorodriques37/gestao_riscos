import { ROTULO_TIER, type TierKind } from '../../lib/calculations';

const TIERS = ['critico', 'alto', 'medio', 'baixo'] as const satisfies readonly TierKind[];

export function TierColorLegend() {
  return (
    <div className="color-legend-row">
      {TIERS.map(tier => (
        <div key={tier} className="color-legend-item">
          <span className="color-legend-swatch" data-tier={tier} />
          {ROTULO_TIER[tier]}
        </div>
      ))}
    </div>
  );
}
