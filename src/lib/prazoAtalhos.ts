import { hojeISO } from './portfolioMetrics';

/**
 * Atalhos de prazo da linha da tarefa: "Hoje", "Sexta" e "+7 dias".
 *
 * Regra pura sobre a data local de quem usa (a mesma de `hojeISO`): o prazo é
 * um dia do calendário, não um instante. "Sexta" é a próxima sexta-feira A
 * PARTIR de hoje — numa sexta, é a própria sexta; no sábado, a da semana que
 * vem. É o "até o fim da semana" de quem combina entrega.
 */
export type AtalhoPrazo = 'hoje' | 'sexta' | 'semana';

export const ROTULO_ATALHO: Record<AtalhoPrazo, string> = {
  hoje: 'Hoje',
  sexta: 'Sexta',
  semana: '+7 dias',
};

export const ATALHOS_PRAZO: readonly AtalhoPrazo[] = ['hoje', 'sexta', 'semana'];

const SEXTA = 5;

function somarDias(base: Date, dias: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + dias);
  return d;
}

export function dataDoAtalho(atalho: AtalhoPrazo, hoje: Date = new Date()): string {
  if (atalho === 'hoje') return hojeISO(hoje);
  if (atalho === 'semana') return hojeISO(somarDias(hoje, 7));
  const faltam = (SEXTA - hoje.getDay() + 7) % 7;
  return hojeISO(somarDias(hoje, faltam));
}
