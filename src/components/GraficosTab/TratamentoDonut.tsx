import { achadoDoTratamento, ROTULO_GRUPO } from '../../lib/filaRiscosUi';
import { buildDonutGradient } from '../../lib/donut';
import { GRUPOS_FILA, type GrupoFila } from '../../lib/portfolioMetrics';
import { plural } from '../../lib/portfolioLabels';

interface TratamentoDonutProps {
  contagem: Record<GrupoFila, number>;
  activeLabel: string | null;
  onLegendClick: (label: string) => void;
}

/**
 * Em que pé está o tratamento de cada risco, pelos MESMOS grupos da Fila de
 * decisão. Este gráfico já contou o campo `status` do risco, que ninguém
 * atualiza desde que o plano de ação virou tarefa: dizia "90% não iniciado"
 * com metade dos riscos já tratada.
 */
export function TratamentoDonut({ contagem, activeLabel, onLegendClick }: TratamentoDonutProps) {
  const total = GRUPOS_FILA.reduce((soma, g) => soma + contagem[g], 0);
  const donutBg = buildDonutGradient(GRUPOS_FILA.map(g => ({ cor: `--fila-${g}`, count: contagem[g] })), total);

  return (
    <div className="card">
      <div className="section-title">{achadoDoTratamento(contagem)}</div>
      <div className="section-subtitle">
        {plural(total, 'risco', 'riscos')} na fila de decisão, pelo plano de ação · selecione um estado para filtrar
      </div>
      <div className="legend-status-row">
        <div className="donut" style={{ width: 160, height: 160, background: donutBg }}>
          <div className="donut-center" style={{ width: 132, height: 132 }}>
            <div className="donut-center-value">{total}</div>
            <div className="donut-center-label">{total === 1 ? 'risco' : 'riscos'}</div>
          </div>
        </div>
        <div className="legend-status-col" role="group" aria-label="Estados do tratamento">
          {GRUPOS_FILA.map(g => (
            <button
              key={g}
              type="button"
              className={`legend-item${activeLabel === ROTULO_GRUPO[g] ? ' active' : ''}`}
              title="Clique para filtrar toda a aba por este estado"
              aria-pressed={activeLabel === ROTULO_GRUPO[g]}
              onClick={() => onLegendClick(ROTULO_GRUPO[g])}
            >
              <span className="legend-swatch" data-grupo={g} />
              <span className="legend-status-label">{ROTULO_GRUPO[g]}</span>
              <span className="legend-status-count">{contagem[g]}</span>
              <span className="legend-status-pct">({total ? Math.round((contagem[g] / total) * 100) : 0}%)</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
