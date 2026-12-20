import { createContext, useContext } from 'react';

/**
 * Abre o "Escolher 3" de uma pessoa (`pessoas.id`). Contexto e não prop pelo
 * mesmo motivo de `SemAgoraContext`: o cabeçalho do grupo está a dois
 * componentes de quem tem a lista inteira. Nulo = a tela não oferece.
 */
export const EscolherAgoraContext = createContext<((donoId: string) => void) | null>(null);

export function useEscolherAgora(): ((donoId: string) => void) | null {
  return useContext(EscolherAgoraContext);
}
