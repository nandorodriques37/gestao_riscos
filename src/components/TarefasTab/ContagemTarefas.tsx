import type { GrupoLista } from './GrupoCabecalho';

interface ContagemTarefasProps {
  visiveis: number;
  total: number;
  /** Grupos na tela, para o "Recolher todos / Abrir todos"; `null` = sem grupos. */
  grupos: GrupoLista[] | null;
  fechados: readonly string[];
  onFechados: (ids: string[]) => void;
}

/**
 * "50 de 233 · Recolher todos". Na Lista mora no cabeçalho da coluna Tarefa,
 * que fica fixo na rolagem; no celular e nas outras vistas, na barra de filtros.
 */
export function ContagemTarefas({ visiveis, total, grupos, fechados, onFechados }: ContagemTarefasProps) {
  const agrupada = grupos != null && grupos.length > 0;
  const todosFechados = agrupada && grupos.every(g => fechados.includes(g.id));
  return (
    <span className="contagem-tarefas">
      {`${visiveis} de ${total}`}
      {agrupada && (
        <>
          {' · '}
          <button
            type="button"
            className="filter-count-acao"
            onClick={() => onFechados(todosFechados ? [] : grupos.map(g => g.id))}
          >
            {todosFechados ? 'Abrir todos' : 'Recolher todos'}
          </button>
        </>
      )}
    </span>
  );
}
