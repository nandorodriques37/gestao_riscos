import { plural } from './portfolioLabels';

export interface DadosDoTitulo {
  /** Tarefas no quadro, de qualquer status. */
  total: number;
  atrasadas: number;
  /** Abertas sem dono (`saudeTrabalho`). */
  semDono: number;
  /** Dessas sem dono, as que mitigam risco crítico (`semDonoEmRiscoCritico`). */
  semDonoEmRiscoCritico: number;
}

/**
 * O título da aba Tarefas afirma o achado, com número calculado dos dados — e
 * escolhe o achado mais grave. Elo partido em risco crítico (mitigação que
 * ninguém assumiu) vem antes de atraso, que vem antes do resto.
 *
 * Quadro vazio cai no texto fixo de reserva.
 */
export function tituloDeTarefas(d: DadosDoTitulo): { texto: string; destaque: boolean } {
  if (d.total === 0) return { texto: 'Tarefas e ações', destaque: false };
  if (d.semDonoEmRiscoCritico > 0) {
    const n = d.semDonoEmRiscoCritico;
    return {
      texto: n === 1
        ? '1 mitigação de risco crítico não tem dono'
        : `${n} mitigações de risco crítico não têm dono`,
      destaque: true,
    };
  }
  const resto = d.semDono > 0 ? `, ${d.semDono} sem dono` : '';
  if (d.atrasadas > 0) {
    return { texto: `${plural(d.atrasadas, 'tarefa atrasada', 'tarefas atrasadas')}${resto}`, destaque: true };
  }
  return { texto: `Nenhuma tarefa atrasada${resto}`, destaque: false };
}
