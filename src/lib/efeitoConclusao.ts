import type { AcaoRisco, Iniciativa, RiskRecord, StoredTask } from '../types';
import { normTaskStatus } from './taskCalculations';
import { SITUACOES_FINAIS, estadoTratamento } from './portfolioMetrics';

/**
 * O que concluir uma mitigação faz com o RISCO dela — a frase do aviso
 * "Concluída · Desfazer". Sem isso, quem fecha a última mitigação não fica
 * sabendo que o risco passou a esperar decisão na aba Riscos.
 *
 * A régua é `estadoTratamento`, a mesma da Fila de decisão: mitigação ligada a
 * uma iniciativa só conta quando a INICIATIVA conclui. Por isso há um terceiro
 * caso, em que concluir a tarefa não muda o risco ainda.
 */
export type EfeitoConclusao =
  | { tipo: 'pronto_fechar'; risco: string }
  | { tipo: 'restam'; risco: string; restam: number }
  | { tipo: 'pela_iniciativa'; risco: string; iniciativa: string };

type TarefaMin = Pick<StoredTask, 'id' | 'risco_id' | 'iniciativa_id' | 'status'>;
type RiscoMin = Pick<RiskRecord, 'risco' | 'resposta' | 'situacao'>;

function statusDaAcao(status: string): AcaoRisco['status'] {
  const n = normTaskStatus(status);
  if (n === 'Concluída') return 'concluida';
  if (n === 'Cancelada') return 'cancelada';
  return 'aberta';
}

export function efeitoDaConclusao(
  tarefa: TarefaMin,
  todas: readonly TarefaMin[],
  risco: RiscoMin | undefined,
  iniciativas: readonly Pick<Iniciativa, 'id' | 'nome' | 'status'>[],
): EfeitoConclusao | null {
  if (!tarefa.risco_id || !risco) return null;
  // Aceito ou já fechado: a conclusão não muda a decisão.
  if (risco.resposta === 'Aceitar' || SITUACOES_FINAIS.has(risco.situacao ?? '')) return null;
  const nome = risco.risco || 'o risco';

  if (tarefa.iniciativa_id) {
    const ini = iniciativas.find(i => i.id === tarefa.iniciativa_id);
    if (ini && ini.status !== 'concluida') return { tipo: 'pela_iniciativa', risco: nome, iniciativa: ini.nome };
  }

  const acoes = todas
    .filter(t => t.risco_id === tarefa.risco_id)
    .map(t => ({
      status: t.id === tarefa.id ? 'concluida' as const : statusDaAcao(t.status),
      iniciativa_id: t.iniciativa_id,
    }));
  if (estadoTratamento(risco, acoes, iniciativas) === 'tratamento_concluido') {
    return { tipo: 'pronto_fechar', risco: nome };
  }
  const porId = new Map(iniciativas.map(i => [i.id, i]));
  const restam = acoes.filter(a => a.status !== 'cancelada' && (
    a.iniciativa_id ? porId.get(a.iniciativa_id)?.status !== 'concluida' : a.status !== 'concluida'
  )).length;
  return { tipo: 'restam', risco: nome, restam };
}

/** A frase do aviso. */
export function textoDoEfeito(e: EfeitoConclusao): string {
  if (e.tipo === 'pronto_fechar') return `Era a última aberta: “${e.risco}” fica pronto para fechar na aba Riscos.`;
  if (e.tipo === 'pela_iniciativa') return `“${e.risco}” só muda quando a iniciativa “${e.iniciativa}” concluir.`;
  return `“${e.risco}” ainda tem ${e.restam} ${e.restam === 1 ? 'mitigação aberta' : 'mitigações abertas'}.`;
}
