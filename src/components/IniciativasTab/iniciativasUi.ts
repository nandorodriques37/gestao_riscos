import type { Iniciativa, Marco } from '../../types';
import { computePrioriz } from '../../lib/calculations';
import { dataPlanoMarco, estadoDoMarco } from '../../lib/marcos';

/** Pendências com prazo primeiro, incluindo as vencidas; entregues e canceladas ficam fora. */
export function proximoMarco(marcos: Marco[], iniciativaId: string): Marco | undefined {
  return marcos.filter(m => m.iniciativa_id === iniciativaId && m.status !== 'entregue' && m.status !== 'cancelado')
    .sort((a, b) => (dataPlanoMarco(a) ?? '9999').localeCompare(dataPlanoMarco(b) ?? '9999') || a.nome.localeCompare(b.nome, 'pt-BR'))[0];
}

export type ComecePorAqui =
  | { kind: 'fim_vencido'; iniciativas: Iniciativa[] }
  | { kind: 'marco_vencido'; n: number; iniciativa: Iniciativa; marco: Marco; dias: number }
  | { kind: 'sem_marco'; n: number; iniciativa: Iniciativa }
  | { kind: 'sem_data'; n: number; iniciativa: Iniciativa; marco: Marco }
  | null;

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/**
 * O "Comece por aqui" da aba, em dados: o que fazer primeiro no portfólio.
 * Ordem: fim planejado vencido (todas de uma vez, no lote) → marco vencido (o
 * mais antigo) → ativa sem marco (a de maior prioridade) → marco sem data. Sem
 * nada disso não há o que recomendar, e a faixa não aparece. Função pura; quem
 * escreve o texto é o componente.
 */
export function comecePorAqui(e: {
  iniciativas: Iniciativa[]; vencidas: Iniciativa[]; marcos: Marco[];
  atrasadas: Iniciativa[]; semMarco: Iniciativa[]; hoje: string;
}): ComecePorAqui {
  if (e.vencidas.length > 0) return { kind: 'fim_vencido', iniciativas: e.vencidas };

  // A encerrada não pede data nem marco: a recomendação é sobre o que ainda anda.
  const abertas = e.iniciativas.filter(i => i.status !== 'concluida' && i.status !== 'cancelada');
  const porId = new Map(abertas.map(i => [i.id, i]));
  const pendentes = e.marcos.filter(m => m.status === 'previsto' && m.iniciativa_id && porId.has(m.iniciativa_id));

  const vencidos = pendentes
    .filter(m => estadoDoMarco(m, e.hoje) === 'atrasado' && e.atrasadas.some(a => a.id === m.iniciativa_id))
    .sort((a, b) => (dataPlanoMarco(a) ?? '').localeCompare(dataPlanoMarco(b) ?? ''));
  if (vencidos.length > 0) {
    const m = vencidos[0];
    return {
      kind: 'marco_vencido', n: e.atrasadas.length, iniciativa: porId.get(m.iniciativa_id!)!, marco: m,
      dias: Math.max(1, diasEntre(dataPlanoMarco(m)!, e.hoje)),
    };
  }

  if (e.semMarco.length > 0) {
    const melhor = [...e.semMarco].sort((a, b) => (computePrioriz(b) ?? -1) - (computePrioriz(a) ?? -1))[0];
    return { kind: 'sem_marco', n: e.semMarco.length, iniciativa: melhor };
  }

  const semData = pendentes.filter(m => dataPlanoMarco(m) == null);
  if (semData.length > 0) {
    return { kind: 'sem_data', n: semData.length, iniciativa: porId.get(semData[0].iniciativa_id!)!, marco: semData[0] };
  }

  return null;
}
