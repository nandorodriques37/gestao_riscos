export function normTaskStatus(status: string | null | undefined): string {
  if (!status) return 'A fazer';
  const u = status.toUpperCase();
  if (u.includes('ANDAMENTO')) return 'Em andamento';
  if (u.includes('CONCLU')) return 'Concluída';
  return status;
}
