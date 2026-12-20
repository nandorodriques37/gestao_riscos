import { useDraggable } from '@dnd-kit/core';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { initials } from '../../lib/taskRows';
import { taskStatusKind } from '../../lib/taskCalculations';
import { onActivateKey } from '../../lib/a11y';
import { MoveMenu, type MoveOption } from './MoveMenu';
import { AnexosBadge } from './AnexosBadge';
import { VinculoChip } from './VinculoChip';
import { PrazoCell } from './PrazoCell';
import { useSemAgora } from './semAgora';
import { DeclararDono, ParadoNaFila, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';
import { DICA_ATALHOS_FILA, filaDaTecla, ROTULO_FILA } from '../../lib/filaRotulos';
import type { Pessoa, TaskStatus } from '../../types';

interface KanbanCardProps {
  row: EnrichedTaskRow;
  /** Coluna onde o card está — o menu desabilita esta opção. */
  currentColumnId: string;
  moveOptions: readonly MoveOption[];
  onMove: (idx: number, columnId: string) => void;
  /** Título do menu ⋯ — "Passar para" quando as colunas são pessoas. */
  moveTitulo?: string;
  /** Presente quando a coluna não é o status: o menu ganha "Mudar status". */
  onStatus?: (idx: number, status: TaskStatus) => void;
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  /** Mover para a fila: pelo menu ⋯ e pelas teclas 1, 2 e 3 no card focado. */
  onFila: AoMudarFila;
  /** "Declarar dono" no rodapé do card sem dono. */
  onDono: AoDeclararDono;
  pessoas: readonly Pessoa[];
  /**
   * Coluna é a fila: o card não repete a faixa (a coluna já diz) e o menu usa
   * as próprias colunas como destinos. Nos outros agrupamentos o card mostra a
   * faixa e o menu ganha a seção "Mover para a fila".
   */
  porFila?: boolean;
}

/**
 * Frente do card. Mesmo vocabulário visual da linha da tabela (`.type-tag`,
 * `.tier-chip`, `.badge`, `.owner-avatar`) — o Kanban é outra disposição dos
 * mesmos dados, não outra linguagem.
 */
export function KanbanCardFace({
  row, currentColumnId, moveOptions, onMove, onToggleConcluida, moveTitulo, onStatus, onFila, onDono, pessoas,
  porFila = false,
}: Omit<KanbanCardProps, 'onOpen'>) {
  const { task: t, normSt, idx, vinculo, dono, atrasada, venceEmDias } = row;
  const concluida = normSt === 'Concluída';
  const titulo = t.tarefa || 'sem título';
  const semAgora = useSemAgora(row);

  return (
    <>
      <div className="kanban-card-top">
        {t.tipo ? <span className="type-tag">{t.tipo}</span> : <span className="kanban-card-sem-tipo">—</span>}
        <span className="badge" data-badge={taskStatusKind(normSt)}>{normSt}</span>
      </div>

      <div className="kanban-card-title"><span className="clamp-3">{titulo}</span></div>

      {vinculo && <div className="kanban-card-vinculo"><VinculoChip vinculo={vinculo} /></div>}

      <div className="kanban-card-badges">
        {/* Fora do agrupamento por fila a coluna não diz a faixa: o card diz. */}
        {!porFila && normSt !== 'Concluída' && normSt !== 'Cancelada' && (
          <span className="fila-chip" data-fila={row.fila}>{ROTULO_FILA[row.fila]}</span>
        )}
        <SinaisChips row={row} />
        <ParadoNaFila row={row} />
        {(t.prazo || vinculo?.rotina) && (
          <PrazoCell prazo={t.prazo} atrasada={atrasada} rotina={!!vinculo?.rotina} venceEm={venceEmDias} />
        )}
        <AnexosBadge quantidade={t.anexos?.length ?? 0} />
      </div>

      <div className="kanban-card-foot">
        {dono ? (
          <div className="owner-cell" title={dono}>
            <span className="owner-avatar" aria-hidden="true">{initials(dono)}</span>
            <span className="owner-name">{dono}</span>
          </div>
        ) : (
          <>
            <span className="kanban-card-sem-resp">Sem responsável</span>
            <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />
          </>
        )}
        <div className="kanban-card-actions">
          <MoveMenu
            options={moveOptions}
            currentId={currentColumnId}
            onMove={col => onMove(idx, col)}
            taskLabel={titulo}
            titulo={moveTitulo}
            status={onStatus ? { atual: normSt, onEscolher: st => onStatus(idx, st) } : undefined}
            fila={porFila ? undefined : { atual: row.fila, onEscolher: f => { void onFila(idx, f); } }}
            semAgora={row.fila === 'agora' ? null : semAgora}
          />
          <button
            className="done-btn"
            onClick={e => { e.stopPropagation(); onToggleConcluida(idx); }}
            onKeyDown={e => e.stopPropagation()}
            aria-pressed={concluida}
            aria-label={concluida ? `Reabrir tarefa: ${titulo}` : `Concluir tarefa: ${titulo}`}
            title={concluida ? 'Reabrir tarefa' : 'Concluir tarefa'}
          >
            <span className="done-check" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}

export function KanbanCard(props: KanbanCardProps) {
  const { row, onOpen, onFila } = props;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: row.idx });
  const aberta = row.normSt !== 'Concluída' && row.normSt !== 'Cancelada';

  // 1 · 2 · 3 no card focado levam a tarefa para Agora · Próximo · Depois. Só
  // com o foco no card em si: dentro do menu ⋯ ou de um select a tecla é deles.
  function aoTeclar(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget && aberta && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const destino = filaDaTecla(e.key);
      if (destino) {
        e.preventDefault();
        if (destino !== row.fila) void onFila(row.idx, destino);
        return;
      }
    }
    onActivateKey(() => onOpen(row.idx))(e);
  }

  return (
    <div
      ref={setNodeRef}
      className="kanban-card"
      data-tier={row.sinais.includes('risco_critico') ? 'critico' : undefined}
      data-dragging={isDragging || undefined}
      data-tarefa-id={row.task.id}
      data-concluida={row.normSt === 'Concluída' || undefined}
      onClick={() => onOpen(row.idx)}
      onKeyDown={aoTeclar}
      aria-label={`Tarefa: ${row.task.tarefa || 'sem título'}`}
      title={aberta ? `Teclas ${DICA_ATALHOS_FILA}` : undefined}
      // `attributes` já traz role="button", tabIndex e aria-roledescription="draggable".
      {...attributes}
      {...listeners}
    >
      <KanbanCardFace {...props} />
    </div>
  );
}
