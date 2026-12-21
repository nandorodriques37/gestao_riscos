import type { RiskRecord } from '../../types';
import { scoreTier } from '../../lib/calculations';
import { onActivateKey } from '../../lib/a11y';

interface HeatmapProps {
  records: RiskRecord[];
  onCellClick: (prob: number, imp: number) => void;
}

const IMPACT_ROWS = [5, 4, 3, 2, 1];
const PROB_COLS = [1, 2, 3, 4, 5];

export function Heatmap({ records, onCellClick }: HeatmapProps) {
  const cells = IMPACT_ROWS.flatMap(imp => PROB_COLS.map(prob => ({
    prob,
    imp,
    count: records.filter(r => r.probab === prob && r.impact === imp).length,
  })));
  // No empate vence a célula mais crítica (maior P × I): é a que se trata primeiro.
  const concentration = cells.reduce((best, cell) => (
    cell.count > best.count || (cell.count === best.count && cell.prob * cell.imp > best.prob * best.imp) ? cell : best
  ), cells[0]);
  const insight = concentration.count
    ? `Maior concentração: P${concentration.prob} × I${concentration.imp} · ${concentration.count} ${concentration.count === 1 ? 'risco' : 'riscos'}`
    : 'Ainda não há riscos avaliados para formar o mapa';

  return (
    <div className="card card-col">
      <div className="section-title">{insight}</div>
      <div className="section-subtitle">Probabilidade × impacto · selecione uma célula para examinar os riscos</div>
      <div className="heatmap-row">
        <div className="heatmap-yaxis-label"><span>IMPACTO →</span></div>
        <div className="heatmap-ylabels">
          {IMPACT_ROWS.map(im => <div key={im} className="heatmap-ylabel">{im}</div>)}
          <div className="heatmap-ylabels-gap" />
        </div>
        <div className="heatmap-grid-wrap">
          <div className="heatmap-grid" role="group" aria-label="Mapa de calor de probabilidade por impacto, grade 5 por 5">
            {cells.map(({ imp, prob, count }) => {
              const clickable = count > 0;
              const label = `Probabilidade ${prob} · Impacto ${imp} · score ${prob * imp} — ${count} ${count === 1 ? 'risco' : 'riscos'}` + (clickable ? ' · clique para filtrar' : '');
              return (
                <div
                  key={`${prob}-${imp}`}
                  className="heatmap-cell"
                  data-tier={scoreTier(prob * imp)}
                  data-empty={count === 0 ? 'true' : undefined}
                  title={label}
                  role={clickable ? 'button' : 'img'}
                  tabIndex={clickable ? 0 : undefined}
                  aria-label={label}
                  onClick={clickable ? () => onCellClick(prob, imp) : undefined}
                  onKeyDown={clickable ? onActivateKey(() => onCellClick(prob, imp)) : undefined}
                >
                  {/* O zero fica visível. Antes o texto da célula vazia era
                      `transparent`, o que apagava a diferença entre "nenhum
                      risco aqui" e "faixa não avaliada". */}
                  {count}
                  <small className="heatmap-score tabular">{prob * imp}</small>
                </div>
              );
            })}
          </div>
          <div className="heatmap-xlabels">
            {PROB_COLS.map(p => <div key={p} className="heatmap-xlabel">{p}</div>)}
          </div>
          <div className="heatmap-axis-caption">PROBABILIDADE →</div>
        </div>
      </div>
    </div>
  );
}
