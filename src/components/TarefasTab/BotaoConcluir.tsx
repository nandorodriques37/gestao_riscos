import type { EnrichedTaskRow } from '../../lib/taskRows';
import { GlifoEstadoTarefa } from '../common/EstadoTarefa';
import { estadoDaLinha } from './estadoDaLinha';

/** O estado da tarefa pela forma, que é também o botão de concluir e reabrir. */
export function BotaoConcluir({ row, onToggle, tabIndex }: {
  row: EnrichedTaskRow;
  onToggle: (idx: number) => void;
  /** Na Planilha, só o da célula ativa entra no Tab. */
  tabIndex?: number;
}) {
  const estado = estadoDaLinha(row);
  const concluida = row.normSt === 'Concluída';
  return (
    <button
      type="button" tabIndex={tabIndex} className="done-btn" data-estado={estado} aria-pressed={concluida}
      aria-label={`${concluida ? 'Reabrir' : 'Concluir'} tarefa: ${row.task.tarefa || 'sem título'}`}
      title={concluida ? 'Concluída — clique para reabrir' : `${row.normSt} — clique para concluir`}
      // A linha e o card inteiros abrem o formulário; o botão é só dele.
      onClick={e => { e.stopPropagation(); onToggle(row.idx); }}
      onKeyDown={e => e.stopPropagation()}
    >
      <GlifoEstadoTarefa estado={estado} />
      <span className="sr-only">{row.normSt}</span>
    </button>
  );
}
