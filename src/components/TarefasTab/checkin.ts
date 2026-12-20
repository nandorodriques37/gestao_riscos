import { createContext, useContext } from 'react';

/**
 * Check-in de prazo de uma pessoa: quantas tarefas pedem decisão e como
 * abrir o roteiro. Contexto pelo mesmo motivo de `EscolherAgoraContext`.
 */
export interface Checkin {
  pendentes: (donoId: string) => number;
  abrir: (donoId: string) => void;
}

export const CheckinContext = createContext<Checkin | null>(null);

export function useCheckin(): Checkin | null {
  return useContext(CheckinContext);
}
