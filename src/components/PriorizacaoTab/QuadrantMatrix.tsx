import type { Quadrant } from '../../types';
import { rotulosQueCabem, posicaoNoEixo, TICKS_EIXO, type MatrixPoint } from './matrixPoints';
import { QUADRANT_DEFS } from './quadrant';
import { onActivateKey } from '../../lib/a11y';
import { EmptyState } from '../common/EmptyState';

interface QuadrantMatrixProps {
  points: MatrixPoint[];
  selectedQuadrant: Quadrant | null;
  /** Clique na bolha: os ranks que ela reúne (um, ou todos do mesmo ponto). */
  onBubbleClick: (ranks: number[]) => void;
  onQuadrantClick: (q: Quadrant) => void;
  /** Bolha sob o mouse — ou item da lista ao lado, que destaca a bolha dele. */
  hoverRank: number | null;
  onHover: (rankIndex: number | null) => void;
}

const POS_CLASS: Record<Quadrant, string> = { qw: 'qp-pos-qw', ga: 'qp-pos-ga', bp: 'qp-pos-bp', rv: 'qp-pos-rv' };
const TINT_CLASS: Record<Quadrant, string> = { qw: 'quad-tint-qw', ga: 'quad-tint-ga', bp: 'quad-tint-bp', rv: 'quad-tint-rv' };
const PILL_CLASS: Record<Quadrant, string> = { qw: 'qp-qw', ga: 'qp-ga', bp: 'qp-bp', rv: 'qp-rv' };

export function QuadrantMatrix({ points, selectedQuadrant, onBubbleClick, onQuadrantClick, hoverRank, onHover }: QuadrantMatrixProps) {
  return (
    <div className="matrix-plot-row">
      <div className="matrix-plot-col">
        <div className="matrix-axis-top" aria-hidden="true">IMPACTO ↑</div>
        <div className="matrix-plot">
          {TICKS_EIXO.map(v => (
            <span key={`y${v}`} className="matrix-tick matrix-tick-y" aria-hidden="true" style={{ top: `${100 - posicaoNoEixo(v)}%` }}>{v}</span>
          ))}
          {QUADRANT_DEFS.map(q => (
            <div key={q.key} className={`matrix-quadrant-tint ${TINT_CLASS[q.key]}`} />
          ))}
          {TICKS_EIXO.map(v => (
            <span key={`g${v}`} aria-hidden="true">
              <span className="matrix-grade matrix-grade-v" style={{ left: `${posicaoNoEixo(v)}%` }} />
              <span className="matrix-grade matrix-grade-h" style={{ top: `${100 - posicaoNoEixo(v)}%` }} />
            </span>
          ))}
          <div className="matrix-divider-v" aria-hidden="true" />
          <div className="matrix-divider-h" aria-hidden="true" />
          <span className="matrix-limite matrix-limite-v" aria-hidden="true">limite 2,5</span>
          {QUADRANT_DEFS.map(q => {
            const active = selectedQuadrant === q.key;
            return (
              <div
                key={q.key}
                className={`quadrant-pill ${POS_CLASS[q.key]} ${PILL_CLASS[q.key]}${active ? ' active' : ''}`}
                title="Clique para filtrar o ranking por este quadrante"
                role="button"
                tabIndex={0}
                aria-pressed={active}
                aria-label={`Filtrar por quadrante ${q.title}`}
                onClick={() => onQuadrantClick(q.key)}
                onKeyDown={onActivateKey(() => onQuadrantClick(q.key))}
              >
                {q.title}
                <div className="quadrant-pill-sub">{q.subtitle}</div>
              </div>
            );
          })}
          {points.length === 0 && (
            <div className="empty-state-overlay">
              <EmptyState message="Nenhuma ação para exibir neste filtro." />
            </div>
          )}
          {points.map(pt => {
            const noHover = hoverRank != null && pt.membros.some(m => m.rankIndex === hoverRank);
            const ranks = pt.membros.map(m => m.rankIndex);
            return (
              <div
                key={pt.rankIndex}
                className={`matrix-bubble${pt.dimmed ? ' dimmed' : ''}${pt.isSelected ? ' selected' : ''}${noHover ? ' hover' : ''}`}
                data-tier={pt.tier}
                title={pt.tooltip}
                role="button"
                tabIndex={0}
                aria-pressed={pt.isSelected}
                aria-label={pt.tooltip}
                onClick={() => onBubbleClick(ranks)}
                onKeyDown={onActivateKey(() => onBubbleClick(ranks))}
                onMouseEnter={() => onHover(pt.rankIndex)}
                onMouseLeave={() => onHover(null)}
                style={{
                  left: `${pt.xPct}%`,
                  top: `${pt.yPct}%`,
                  width: pt.size,
                  height: pt.size,
                  transform: `translate(-50%,-50%)${pt.isSelected ? ' scale(1.15)' : ''}`,
                  fontSize: pt.size >= 30 ? 12 : 11,
                }}
              >
                {pt.num}
                {pt.contagem > 1 && <span className="matrix-bubble-n tabular" aria-hidden="true">{pt.contagem}</span>}
              </div>
            );
          })}
          {/* Rótulo direto nas primeiras bolhas (e na que está sob o mouse):
              a melhor peça do app era sabotada pela legenda indireta — cada
              número exigia uma consulta à lista ao lado. */}
          {rotulosQueCabem(points, hoverRank).map(pt => (
            <div
              key={`r-${pt.rankIndex}`}
              className="matrix-rotulo"
              data-acima={pt.yPct > 78 || undefined}
              data-borda={pt.xPct > 82 ? 'dir' : pt.xPct < 18 ? 'esq' : undefined}
              aria-hidden="true"
              style={{
                left: `${pt.xPct}%`,
                top: pt.yPct > 78 ? `calc(${pt.yPct}% - ${pt.size / 2 + 3}px)` : `calc(${pt.yPct}% + ${pt.size / 2 + 3}px)`,
              }}
            >
              {pt.rotulo}
            </div>
          ))}
        </div>
        <div className="matrix-xaxis" aria-hidden="true">
          {TICKS_EIXO.map(v => (
            <span key={v} className="matrix-tick matrix-tick-x" style={{ left: `${posicaoNoEixo(v)}%` }}>{v}</span>
          ))}
        </div>
        <div className="matrix-axis-hint">
          <span className="matrix-axis-hint-edge">menor esforço</span>
          <span className="matrix-axis-hint-main">ESFORÇO →</span>
          <span className="matrix-axis-hint-edge">maior esforço</span>
        </div>
      </div>
    </div>
  );
}
