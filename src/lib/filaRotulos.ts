// Texto das faixas da fila e dos sinais, em um lugar só. `filaTarefas.ts` é
// puro e não conhece rótulo; quem escreve na tela lê daqui.
import { FILAS, JANELA_VENCE_DIAS, type Fila, type SinalFila } from './filaTarefas';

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

/**
 * O que vence logo num grupo: "1 vence hoje · 1 em 2 dias". Com três datas ou
 * mais a lista não se lê, e fica só a conta. Recebe `venceEmDias` de cada linha.
 */
export function rotuloVencimentos(dias: readonly (number | null | undefined)[]): string | null {
  const porDia = new Map<number, number>();
  for (const d of dias) if (d != null) porDia.set(d, (porDia.get(d) ?? 0) + 1);
  const total = [...porDia.values()].reduce((s, n) => s + n, 0);
  if (total === 0) return null;
  const vence = (n: number) => (n === 1 ? 'vence' : 'vencem');
  if (porDia.size > 2) return `${total} ${vence(total)} em ${JANELA_VENCE_DIAS} dias`;
  return [...porDia].sort((a, b) => a[0] - b[0])
    .map(([d, n], i) => `${n} ${i === 0 ? `${vence(n)} ` : ''}${d <= 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`}`)
    .join(' · ');
}

/** "venceu ontem" · "venceu há 5 dias". */
export function rotuloAtraso(dias: number): string {
  return dias === 1 ? 'venceu ontem' : `venceu há ${dias} dias`;
}
