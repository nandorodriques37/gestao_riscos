import { createContext, useContext } from 'react';
import type { EnrichedTaskRow } from '../../lib/taskRows';

/**
 * Por que esta tarefa NÃO pode ir para o Agora agora ("cheio, 3 de 3", "pede
 * dono"), ou nulo se pode. Contexto e não prop: a conta precisa do quadro
 * inteiro (as vagas são da pessoa, não da tela), e a linha, o cartão e o menu
 * do card estão a três componentes de quem tem a lista.
 */
export const SemAgoraContext = createContext<(row: EnrichedTaskRow) => string | null>(() => null);

export function useSemAgora(row: EnrichedTaskRow): string | null {
  return useContext(SemAgoraContext)(row);
}
