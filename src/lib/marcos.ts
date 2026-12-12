import type { Marco } from '../types';

export type EstadoMarco = 'entregue' | 'atrasado' | 'previsto' | 'cancelado';

/**
 * Estado visual do marco. `atrasado` não é um status do banco: é `previsto` com
 * a data atual já vencida. Guardar isso como coluna daria um campo que precisa
 * de um cron para continuar verdadeiro.
 */
export function estadoDoMarco(m: Marco, hoje: string): EstadoMarco {
  if (m.status === 'cancelado') return 'cancelado';
  if (m.status === 'entregue') return 'entregue';
  const data = m.data_plano_atual ?? m.data_plano_original;
  return data != null && data < hoje ? 'atrasado' : 'previsto';
}

/** Data em que o marco de fato está hoje: a real, se houver; senão a planejada. */
export function dataEfetiva(m: Marco): string | null {
  return m.data_real ?? m.data_plano_atual ?? m.data_plano_original;
}

/**
 * Forma do quadradinho do marco. Estende o estado com o "em curso": o marco
 * não tem status próprio para isso, então é o PRÓXIMO pendente da iniciativa —
 * o que está na vez. Atrasado vence qualquer outro (a forma muda para
 * triângulo), porque é o único que pede ação.
 */
export type FormaMarco = 'entregue' | 'em_curso' | 'previsto' | 'atrasado' | 'cancelado';

export const ROTULO_FORMA_MARCO: Record<FormaMarco, string> = {
  entregue: 'Entregue',
  em_curso: 'Em curso (o próximo)',
  previsto: 'Não iniciado',
  atrasado: 'Atrasado',
  cancelado: 'Cancelado',
};

export function formaDoMarco(m: Marco, hoje: string, proximoId?: string | null): FormaMarco {
  const e = estadoDoMarco(m, hoje);
  if (e === 'previsto' && proximoId != null && m.id === proximoId) return 'em_curso';
  return e;
}
