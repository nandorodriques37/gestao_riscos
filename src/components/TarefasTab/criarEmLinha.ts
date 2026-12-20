import { createContext, useContext } from 'react';
import type { Fila } from '../../lib/filaTarefas';
import type { GrupoLista } from './GrupoCabecalho';

/**
 * O que a criação em linha herda do grupo onde nasce: a fila, o dono e a
 * frente que o grupo significa. `dono_id` nulo = o grupo não diz quem, e a
 * linha pede o dono (tarefa livre exige dono e prazo, também aqui).
 */
export interface PresetRapido {
  fila: Fila;
  dono_id: string | null;
  tipo: string;
}

export interface CriarEmLinha {
  /** Nulo quando o grupo não aceita tarefa nova (Encerradas, Sem dono, Agora cheio). */
  presetDoGrupo: (grupo: GrupoLista) => PresetRapido | null;
  /** Grava. Devolve a mensagem de erro, ou nulo quando criou. */
  criar: (preset: PresetRapido, titulo: string, prazo: string, donoId: string) => Promise<string | null>;
  /** Fichas ativas, para quando o grupo não diz o dono. */
  pessoas: readonly { id: string; nome: string }[];
}

/**
 * Contexto e não prop, como `SemAgoraContext`: o topo do grupo está na
 * tabela e nos cartões do celular, a dois componentes de quem cria.
 */
export const CriarEmLinhaContext = createContext<CriarEmLinha | null>(null);

export function useCriarEmLinha(): CriarEmLinha | null {
  return useContext(CriarEmLinhaContext);
}
