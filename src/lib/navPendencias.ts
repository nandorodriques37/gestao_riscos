import type { Tab } from '../types';
import type { Lacuna } from './portfolioMetrics';

/**
 * O selo de pendência de um destino do trilho. `alarme` decide a cor: laranja
 * só quando o número é um problema (elo solto, parada, atraso); contagem
 * neutra é só texto. O selo sempre leva o NÚMERO — a cor nunca viaja sozinha.
 */
export interface Pendencia {
  n: number;
  alarme: boolean;
}

export type Pendencias = Partial<Record<Tab, Pendencia>>;

/**
 * Deriva os selos do trilho das MESMAS lacunas do Painel (`cadeiaQuebrada`):
 * o "94" do Painel e a soma da lista de atenção são a mesma conta, e o selo de
 * Riscos é a lacuna de risco sem tratamento. Destino sem pendência não ganha
 * selo; Objetivos mostra quantos há, em neutro, porque não existe "objetivo
 * pendente" fora das lacunas de cadeia (essas moram no Painel).
 */
export function pendenciasDoTrilho(lacunas: Lacuna[], objetivosAtivos: number): Pendencias {
  const n = (chave: Lacuna['chave']) => lacunas.find(l => l.chave === chave)?.n ?? 0;
  const soma = lacunas.reduce((t, l) => t + l.n, 0);
  const out: Pendencias = {};
  if (soma > 0) out.painel = { n: soma, alarme: true };
  if (objetivosAtivos > 0) out.objetivos = { n: objetivosAtivos, alarme: false };
  const paradas = n('iniciativa_parada');
  if (paradas > 0) out.iniciativas = { n: paradas, alarme: true };
  const semTratamento = n('risco_sem_tratamento');
  if (semTratamento > 0) out.registro = { n: semTratamento, alarme: true };
  const atrasadas = n('trabalho_atrasado');
  if (atrasadas > 0) out.tarefas = { n: atrasadas, alarme: true };
  return out;
}
