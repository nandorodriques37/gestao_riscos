import type { BadgeKind } from './calculations';

export function normTaskStatus(status: string | null | undefined): string {
  if (!status) return 'A fazer';
  const u = status.toUpperCase();
  if (u.includes('ANDAMENTO')) return 'Em andamento';
  if (u.includes('CONCLU')) return 'Concluída';
  return status;
}

export function taskStatusKind(norm: string): BadgeKind {
  if (norm === 'Em andamento') return 'atencao';
  if (norm === 'Concluída') return 'ok';
  return 'neutro';
}
