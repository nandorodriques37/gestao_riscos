import { createContext, useContext } from 'react';

/**
 * Seleção múltipla da Lista. Contexto e não prop pelo mesmo motivo do
 * `SemAgoraContext`: a linha, o cartão e o cabeçalho do grupo estão a três
 * componentes de quem tem a lista, e as linhas são memoizadas.
 *
 * `ativa` falso = a Lista de sempre: o clique na linha abre a tarefa e o
 * botão da frente conclui. Ativa, o clique marca (Shift marca o intervalo) e
 * a frente vira a caixa de marcar.
 */
export interface Selecao {
  ativa: boolean;
  marcadas: ReadonlySet<string>;
  alternar: (id: string, intervalo: boolean) => void;
  /** Marca todas as do grupo; com todas marcadas, desmarca. */
  alternarGrupo: (ids: readonly string[]) => void;
}

const INATIVA: Selecao = { ativa: false, marcadas: new Set(), alternar: () => {}, alternarGrupo: () => {} };

export const SelecaoContext = createContext<Selecao>(INATIVA);

export function useSelecao(): Selecao {
  return useContext(SelecaoContext);
}
