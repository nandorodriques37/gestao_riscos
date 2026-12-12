import { createContext, useContext } from 'react';
import type { Pessoa, StoredTask, Task } from '../../types';

/**
 * O que as Anotações sabem do trabalho: as tarefas (para o chip mostrar o
 * estado vivo), as pessoas ativas (o popover pede um dono) e como criar uma.
 * Vem do `App` (`useTasks`, `usePortfolio`) — a aba não abre uma segunda
 * leitura das mesmas tarefas.
 */
export interface ContextoTarefasNota {
  tarefas: readonly StoredTask[];
  /** A lista de tarefas ainda não chegou: o chip não pode dizer "removida". */
  carregando: boolean;
  /** Só as pessoas ativas, em ordem de nome. */
  pessoas: readonly Pessoa[];
  /** `POST /api/tasks`. Rejeita com a mensagem do servidor (422: Agora cheio, sem dono). */
  criarTarefa(dados: Partial<Task>): Promise<StoredTask>;
}

export const TarefasNotaContext = createContext<ContextoTarefasNota | null>(null);

export function useTarefasNota(): ContextoTarefasNota | null {
  return useContext(TarefasNotaContext);
}
