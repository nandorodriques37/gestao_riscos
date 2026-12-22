import { useDroppable } from '@dnd-kit/core';
import type { ReactNode } from 'react';

interface KanbanColumnProps {
  id: string;
  label: string;
  count: number;
  /** Sob o nome: o que atrasa e as vagas do Agora. */
  apoio?: ReactNode;
  /** Coluna "Sem dono": o nome sai em alerta, é elo partido. */
  semDono?: boolean;
  /** Texto da coluna vazia, que também é a promessa do que o drop vai fazer. */
  emptyHint: string;
  onAdd: () => void;
  /** Coluna só de leitura (Encerradas): não recebe drop nem criação. */
  soLeitura?: boolean;
  children: ReactNode;
}

/**
 * Coluna do quadro: cabeçalho fixo, com a criação dentro dele, e corpo rolável. O
 * corpo inteiro é a zona de drop — uma coluna vazia continua sendo alvo válido,
 * com altura mínima para poder ser acertada.
 */
export function KanbanColumn({ id, label, count, apoio, semDono, emptyHint, onAdd, soLeitura, children }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: soLeitura });

  return (
    <section className="kanban-column" data-so-leitura={soLeitura || undefined} aria-label={`${label}: ${count} tarefa${count === 1 ? '' : 's'}`}>
      <header className="kanban-column-header links-curtos">
        <span className="kanban-column-label" data-sem-dono={semDono || undefined} title={label}>{label}</span>
        <span className="kanban-column-count">{count}</span>
        {!soLeitura && (
          <button type="button" className="link-ini kc-nova" onClick={onAdd} aria-label={`Nova tarefa em ${label}`}>+ Nova</button>
        )}
        <div className="kanban-column-sub">{apoio}</div>
      </header>

      <div className="kanban-column-body" ref={setNodeRef} data-over={isOver || undefined}>
        {count === 0 ? <p className="kanban-column-empty">{emptyHint}</p> : children}
      </div>
    </section>
  );
}
