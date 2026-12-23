// Texto das faixas da fila e dos sinais, em um lugar só. `filaTarefas.ts` é
// puro e não conhece rótulo; quem escreve na tela lê daqui.
import { FILAS, type Fila, type SinalFila } from './filaTarefas';

export const ROTULO_FILA: Record<Fila, string> = {
  agora: 'Agora',
  proximo: 'Próximo',
  depois: 'Depois',
};

/** Tecla que leva um cartão focado do Quadro para a faixa (1, 2 ou 3). */
export const ATALHO_FILA: Record<Fila, string> = { agora: '1', proximo: '2', depois: '3' };

/** "1 = Agora · 2 = Próximo · 3 = Depois", para o tooltip do cartão. */
export const DICA_ATALHOS_FILA = FILAS.map(f => `${ATALHO_FILA[f]} = ${ROTULO_FILA[f]}`).join(' · ');

export function filaDaTecla(tecla: string): Fila | null {
  return FILAS.find(f => ATALHO_FILA[f] === tecla) ?? null;
}

export const ROTULO_SINAL: Record<SinalFila, string> = {
  atrasada: 'atrasada',
  vence_7d: 'vence em até 7 dias',
  risco_critico: 'risco crítico',
};

/** "vence hoje" · "vence amanhã" · "vence em 5 d". */
export function rotuloVencimento(dias: number): string {
  if (dias <= 0) return 'vence hoje';
  if (dias === 1) return 'vence amanhã';
  return `vence em ${dias} d`;
}

/** "venceu ontem" · "venceu há 5 dias". */
export function rotuloAtraso(dias: number): string {
  return dias === 1 ? 'venceu ontem' : `venceu há ${dias} dias`;
}
