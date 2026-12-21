import type { RankedListItem } from './matrixPoints';
import { EmptyState } from '../common/EmptyState';
import { formatarNota, formatarNumero } from '../../lib/portfolioLabels';

interface RankedListProps {
  items: RankedListItem[];
  title: string;
  filterActive: boolean;
  selectedRanks: number[] | null;
  onItemClick: (rankIndex: number) => void;
  onClearFilter: () => void;
  hoverRank: number | null;
  onHover: (rankIndex: number | null) => void;
}

export function RankedList({ items, title, filterActive, selectedRanks, onItemClick, onClearFilter, hoverRank, onHover }: RankedListProps) {
  return (
    <div className="ranked-list-panel">
      <div className="ranked-list-header">
        <span className="ranked-list-title">{title}</span>
        {filterActive && (
          <button className="ranked-list-clear" onClick={onClearFilter}>Limpar filtro ×</button>
        )}
      </div>
      <div className="ranked-list-body">
        {items.length === 0 && <EmptyState message="Nenhuma ação neste filtro." />}
        {items.map(item => (
          <button
            key={item.rankIndex}
            className={`ranked-item${selectedRanks?.includes(item.rankIndex) ? ' selected' : ''}${hoverRank === item.rankIndex ? ' hover' : ''}`}
            aria-pressed={!!selectedRanks?.includes(item.rankIndex)}
            onClick={() => onItemClick(item.rankIndex)}
            onMouseEnter={() => onHover(item.rankIndex)}
            onMouseLeave={() => onHover(null)}
          >
            <span className="ranked-item-num" data-tier={item.tier}>{item.num}</span>
            <div className="ranked-item-body">
              <div className="ranked-item-action clamp-2">{item.acoes}</div>
              <div className="ranked-item-eig">E {formatarNota(item.esforco)} · I {formatarNota(item.impacto2)} · G {formatarNota(item.gravidade)}{item.concluida && ' · concluída'}</div>
            </div>
            <span className="tier-chip" data-tier={item.tier}>
              <span className="tier-dot" />
              {formatarNumero(item.prioriz, 2)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
