import type { EnrichedTaskRow } from './taskRows';
import { aberta } from './agrupamentoDono';
import { situacaoDoPrazo } from './checkinPrazo';
import { hojeISO } from './portfolioMetrics';
import { plural } from './portfolioLabels';

/** O título em pedaços: só o `alarme` leva a tinta de alerta. */
export interface TituloComAlarme {
  antes: string;
  alarme: string;
  depois: string;
}

const semAlarme = (antes: string): TituloComAlarme => ({ antes, alarme: '', depois: '' });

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
export function tituloDeTarefas(d: DadosDoTitulo): TituloComAlarme {
  if (d.total === 0) return semAlarme('Tarefas e ações');
  if (d.semDonoEmRiscoCritico > 0) {
    const n = d.semDonoEmRiscoCritico;
    return {
      antes: '',
      alarme: plural(n, 'mitigação de risco crítico', 'mitigações de risco crítico'),
      depois: n === 1 ? ' não tem dono' : ' não têm dono',
    };
  }
  const resto = d.semDono > 0 ? `, ${d.semDono} sem dono` : '';
  if (d.atrasadas > 0) {
    return { antes: '', alarme: plural(d.atrasadas, 'tarefa atrasada', 'tarefas atrasadas'), depois: resto };
  }
  return semAlarme(`Nenhuma tarefa atrasada${resto}`);
}

/** De quem cobrar: o nome, ou o elo que falta. */
const deQuem = (r: EnrichedTaskRow) => (r.task.dono_id ? `é de ${r.dono}` : 'está sem dono');

/**
 * A linha sob o título, com um fato que ele ainda não disse: há quanto tempo a
 * mais antiga está vencida e de quem ela é; sem atraso, a próxima que vence.
 * Rotina fica fora, como em toda conta de prazo.
 */
export function apoioDeTarefas(rows: readonly EnrichedTaskRow[], hoje: string = hojeISO()): string {
  if (rows.length === 0) return 'O trabalho do time e as mitigações de risco, numa lista só.';
  const abertas = rows.filter(aberta);
  if (abertas.length === 0) return 'Nada em aberto: tudo o que está aqui já foi encerrado.';

  const porPrazo = abertas
    .filter(r => r.task.prazo && r.task.triagem !== 'rotina')
    .sort((a, b) => a.task.prazo!.localeCompare(b.task.prazo!));
  const atrasadas = porPrazo.filter(r => r.atrasada);
  if (atrasadas.length > 0) {
    const quem = atrasadas.length === 1 ? 'A única atrasada' : 'A mais antiga';
    return `${quem} ${situacaoDoPrazo(atrasadas[0], hoje)} e ${deQuem(atrasadas[0])}.`;
  }
  const proxima = porPrazo[0];
  if (!proxima) return `${plural(abertas.length, 'aberta', 'abertas')}, nenhuma com prazo combinado.`;
  const dias = Math.round((Date.parse(proxima.task.prazo!) - Date.parse(hoje)) / 86_400_000);
  const quando = dias <= 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`;
  return `A próxima vence ${quando} e ${deQuem(proxima)}.`;
}
