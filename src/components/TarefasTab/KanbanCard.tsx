import { useDraggable } from '@dnd-kit/core';
import type { Pessoa, TaskStatus } from '../../types';
import { onActivateKey } from '../../lib/a11y';
import { DICA_ATALHOS_FILA, filaDaTecla, ROTULO_FILA, rotuloAtraso, rotuloVencimento } from '../../lib/filaRotulos';
import { dataCurta } from '../../lib/portfolioLabels';
import { hojeISO } from '../../lib/portfolioMetrics';
import { diasDeAtraso, type EnrichedTaskRow } from '../../lib/taskRows';
import type { KanbanGroupBy } from '../../lib/uiPrefs';
import { AnexosBadge } from './AnexosBadge';
import { BotaoConcluir } from './BotaoConcluir';
import { DeclararDono, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';
import { MoveMenu, type MoveOption } from './MoveMenu';
import { useSemAgora } from './semAgora';
import { VinculoChip } from './VinculoChip';

interface KanbanCardProps {
  row: EnrichedTaskRow;
  /** O que a coluna é: o card não repete o que ela já diz. */
  por: KanbanGroupBy;
  /** Coluna onde o card está — o menu desabilita esta opção. */
  currentColumnId: string;
  moveOptions: readonly MoveOption[];
  onMove: (idx: number, columnId: string) => void;
  /** Por responsável o arraste troca o dono: o status muda pelo menu ⋯. */
  onStatus: (idx: number, status: TaskStatus) => void;
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  /** Mover para a fila: pelo menu ⋯ e pelas teclas 1, 2 e 3 no card focado. */
  onFila: AoMudarFila;
  onDono: AoDeclararDono;
  pessoas: readonly Pessoa[];
}

/** O nome, quando vence, de quem é e a frente. O estado é o glifo; a palavra só entra quando não é "A fazer". */
export function KanbanCardFace({
  row, por, currentColumnId, moveOptions, onMove, onStatus, onToggleConcluida, onFila, onDono, pessoas,
}: Omit<KanbanCardProps, 'onOpen'>) {
  const { task: t, normSt, idx, vinculo, dono, parado } = row;
  const encerrada = normSt === 'Concluída' || normSt === 'Cancelada';
  const titulo = t.tarefa || 'sem título';
  const semAgora = useSemAgora(row);
  const porPessoa = por === 'responsavel';
  // Por pessoa a coluna é dividida pela fila: os dois já dizem em que fila está.
  const dizFila = por !== 'fila' && !porPessoa;

  return (
    <>
      <BotaoConcluir row={row} onToggle={onToggleConcluida} />
      <div className="kc-corpo">
        <div className="kanban-card-title"><span className="clamp-3">{titulo}</span></div>
        <div className="kc-meta">
          <Quando row={row} />
          {por !== 'status' && normSt !== 'A fazer' && normSt !== 'Concluída' && <span className="kc-dono">{normSt}</span>}
          {!dizFila && parado && <span title={`Está ${parado.texto} sem mudar de fila`}>há {parado.dias} dias</span>}
        </div>
        <div className="kc-meta">
          {t.dono_id || encerrada
            ? !porPessoa && dono && <span className="kc-dono" title={dono}>{dono}</span>
            : <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />}
          {dizFila && !encerrada && <span className="kc-dono">{parado ? parado.texto : ROTULO_FILA[row.fila]}</span>}
          {por !== 'frente' && t.tipo && <span className="kc-frente" title={t.tipo}>{t.tipo}</span>}
        </div>
        <div className="kanban-card-badges">
          {vinculo && <VinculoChip vinculo={vinculo} />}
          <SinaisChips row={row} />
          <AnexosBadge quantidade={t.anexos?.length ?? 0} />
        </div>
      </div>
      <MoveMenu
        options={moveOptions}
        currentId={currentColumnId}
        onMove={col => onMove(idx, col)}
        taskLabel={titulo}
        titulo={porPessoa ? 'Passar para' : 'Mover para'}
        status={porPessoa ? { atual: normSt, onEscolher: st => onStatus(idx, st) } : undefined}
        fila={por === 'fila' ? undefined : { atual: row.fila, onEscolher: f => { void onFila(idx, f); } }}
        semAgora={row.fila === 'agora' ? null : semAgora}
      />
    </>
  );
}

/** "31/08 · venceu há 113 dias", numa peça só: a data nunca perde o quanto. */
function Quando({ row }: { row: EnrichedTaskRow }) {
  const { task: { prazo }, vinculo, atrasada, venceEmDias } = row;
  if (vinculo?.rotina) return <span title="Controle contínuo, sem prazo">contínuo</span>;
  if (!prazo) return null;
  const quanto = atrasada ? rotuloAtraso(diasDeAtraso(prazo)) : venceEmDias != null ? rotuloVencimento(venceEmDias) : null;
  return (
    <span className="kc-quando tabular" data-alerta={atrasada || undefined}>
      {[dataCurta(prazo, hojeISO()), quanto].filter(Boolean).join(' · ')}
    </span>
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
