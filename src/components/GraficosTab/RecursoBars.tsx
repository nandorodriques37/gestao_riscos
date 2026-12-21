import { ROTULO_GRUPO } from '../../lib/filaRiscosUi';
import { GRUPOS_FILA } from '../../lib/portfolioMetrics';
import { plural } from '../../lib/portfolioLabels';
import type { RecursoBar } from './scoreBars';

interface RecursoBarsProps {
  bars: RecursoBar[];
  onClick: (name: string) => void;
}

export function RecursoBars({ bars, onClick }: RecursoBarsProps) {
  const total = bars.reduce((soma, b) => soma + b.total, 0);
  // "Sem recurso definido" é campo em branco: nunca vira o achado da frase.
  const lider = bars.find(b => !b.semRecurso);
  const presentes = GRUPOS_FILA.filter(g => bars.some(b => b.partes.some(p => p.grupo === g)));

  return (
    <div className="card">
      <div className="section-header-row">
        <div>
          <div className="section-title">
            {total === 0 ? 'Ainda não há risco para distribuir por recurso'
              : lider ? `${lider.name} responde por ${lider.total} de ${plural(total, 'risco', 'riscos')}`
                : 'Nenhum risco tem recurso definido'}
          </div>
          <div className="section-subtitle">Riscos por recurso, segmentados pelo estado do tratamento</div>
        </div>
        <div className="color-legend-row">
          {presentes.map(g => (
            <div key={g} className="color-legend-item">
              <span className="color-legend-swatch" data-grupo={g} />{ROTULO_GRUPO[g]}
            </div>
          ))}
        </div>
      </div>
      <div className="bar-list">
        {bars.map(b => {
          const partes = b.partes.map(p => `${ROTULO_GRUPO[p.grupo]} ${p.n}`).join(', ');
          return (
            <button
              key={b.name}
              type="button"
              className="bar-row"
              data-recurso={b.name}
              title={`${partes}. Clique para filtrar toda a aba por este recurso`}
              aria-label={`${b.name}: ${plural(b.total, 'risco', 'riscos')} (${partes}). Clique para filtrar.`}
              onClick={() => onClick(b.name)}
            >
              <div className="bar-head">
                <span className="bar-name" title={b.name}>{b.name}</span>
                <span className="bar-score">{b.total}</span>
              </div>
              <div className="bar-track">
                {/* Vão de 2px de superfície entre os segmentos (ver charts.css). */}
                <div className="stack-fill-wrap" style={{ width: `${b.wrapPct}%` }}>
                  {b.partes.map(p => (
                    <div key={p.grupo} className="stack-parte" data-grupo={p.grupo} style={{ width: `${p.pct}%` }} />
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
