import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { routeHash } from '../../lib/navigation';
import { estadoDoChip, rotuloDoChip, type EstadoDoChip } from '../../lib/tarefaDeNota';
import { useTarefasNota } from './TarefasNotaContext';

const DICA: Record<EstadoDoChip, string> = {
  carregando: 'Tarefa',
  aberta: 'Tarefa aberta',
  concluida: 'Tarefa concluída',
  cancelada: 'Tarefa cancelada',
  removida: 'Tarefa removida',
};

/** Círculo vazio (aberta) ou com o visto (concluída): o estado nunca viaja só por cor. */
function Marca({ estado }: { estado: EstadoDoChip }) {
  return (
    <svg className="nota-tarefa-chip-marca" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      {estado === 'concluida' && <path d="M8 12.5l3 3 5-6" />}
      {(estado === 'cancelada' || estado === 'removida') && <path d="M8 12h8" />}
    </svg>
  );
}

/**
 * O chip lê a tarefa de verdade a cada render: o documento guarda só o id.
 * Sem contexto (página fora do `App`, teste), mostra o rótulo sem estado.
 */
export function TarefaChipView({ node }: ReactNodeViewProps) {
  const ctx = useTarefasNota();
  const id = String(node.attrs.tarefaId ?? '');
  const dono = String(node.attrs.dono ?? '');
  const tarefa = ctx?.tarefas.find(t => t.id === id);
  const estado: EstadoDoChip = ctx ? estadoDoChip(tarefa, ctx.carregando) : 'carregando';
  const rotulo = estado === 'removida' ? 'tarefa removida' : rotuloDoChip(dono);
  return (
    <NodeViewWrapper as="span" className="nota-tarefa-chip-no" contentEditable={false}>
      {estado === 'removida' ? (
        <span className="nota-tarefa-chip" data-estado={estado} title={DICA[estado]}>
          <Marca estado={estado} />
          {rotulo}
        </span>
      ) : (
        <a
          className="nota-tarefa-chip"
          data-estado={estado}
          href={routeHash({ tab: 'tarefas', tarefa: id })}
          title={`${DICA[estado]} · abrir em Tarefas`}
          draggable={false}
        >
          <Marca estado={estado} />
          <span className="sr-only">{DICA[estado]}: </span>
          {rotulo}
        </a>
      )}
    </NodeViewWrapper>
  );
}
