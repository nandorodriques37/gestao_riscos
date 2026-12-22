// Uma linha por pessoa: o que ela carrega, contado pelas mesmas réguas do resto
// do app (`portfolioMetrics`, `filaTarefas`), nunca reescritas aqui.
import type { Iniciativa, Objetivo, Pessoa, StoredTask } from '../types';
import { contagemNoAgora, estaAberta } from './filaTarefas';
import { fimDaIniciativa } from './planoKr';
import { plural } from './portfolioLabels';
import { cargaPorPessoa, iniciativaAtiva, periodoDe, wipPorDono } from './portfolioMetrics';

export interface LinhaPessoa {
  pessoa: Pessoa;
  /** Iniciativas ativas, a régua da carga. */
  iniciativas: number;
  emExecucao: number;
  /** Mais em execução ao mesmo tempo do que `LIMITE_WIP`. */
  acimaDoLimite: boolean;
  objetivos: number;
  /** Tarefas abertas e, delas, as que estão no Agora. */
  tarefas: number;
  agora: number;
  /** Dias de projeto no mês; `null` = não há como medir. */
  dias: number | null;
  /** Capacidade declarada, em dias de projeto por mês. */
  teto: number | null;
  acimaDoTeto: boolean;
  /** Tem iniciativa ativa e nenhuma carga no mês: por quê. */
  semCarga: string | null;
}

/** Cada causa pede uma coisa diferente: preencher, replanejar ou nada. */
function motivoSemCarga(ativas: readonly Iniciativa[], hoje: string): string {
  const incompletas = ativas.filter(i => i.esforco_dias == null || !i.inicio || !fimDaIniciativa(i)).length;
  if (incompletas > 0) {
    return `falta esforço ou data ${ativas.length === 1 ? 'na iniciativa' : `em ${plural(incompletas, 'iniciativa', 'iniciativas')}`}`;
  }
  const vencidas = ativas.filter(i => fimDaIniciativa(i)! < hoje).length;
  return vencidas > 0
    ? `${plural(vencidas, 'iniciativa vencida', 'iniciativas vencidas')}, fora da conta`
    : 'nada previsto para este mês';
}

/** Quem carrega mais vem primeiro: dias do mês, depois iniciativas, tarefas abertas e nome. */
export function linhasDePessoas({ pessoas, objetivos, iniciativas, tarefas, hoje }: {
  pessoas: Pessoa[]; objetivos: Objetivo[]; iniciativas: Iniciativa[]; tarefas: StoredTask[]; hoje: string;
}): LinhaPessoa[] {
  const carga = new Map(cargaPorPessoa(iniciativas, pessoas, periodoDe(hoje)).map(c => [c.pessoa.id, c]));
  const execucao = new Map(wipPorDono(iniciativas, pessoas).map(w => [w.pessoa?.id, w]));
  return pessoas.map(pessoa => {
    const ativas = iniciativas.filter(i => i.dono_id === pessoa.id && iniciativaAtiva(i));
    const c = carga.get(pessoa.id);
    const w = execucao.get(pessoa.id);
    return {
      pessoa,
      iniciativas: ativas.length,
      emExecucao: w?.wip ?? 0,
      acimaDoLimite: w?.acimaDoLimite ?? false,
      objetivos: objetivos.filter(o => o.dono_id === pessoa.id).length,
      tarefas: tarefas.filter(t => t.dono_id === pessoa.id && estaAberta(t)).length,
      agora: contagemNoAgora(tarefas, pessoa.id),
      dias: c?.diasNoPeriodo ?? null,
      teto: pessoa.dias_projeto_mes,
      acimaDoTeto: c?.acimaDaCapacidade ?? false,
      semCarga: c || ativas.length === 0 ? null : motivoSemCarga(ativas, hoje),
    };
  }).sort((a, b) => (
    (b.dias ?? -1) - (a.dias ?? -1) || b.iniciativas - a.iniciativas || b.tarefas - a.tarefas
    || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt-BR')
  ));
}

/**
 * Quem não tem iniciativa ativa, objetivo nem tarefa aberta. Não some: fica na
 * linha "N pessoas sem iniciativa nem tarefa aberta", a um clique.
 */
export function pessoasSemTrabalho(linhas: readonly LinhaPessoa[]): LinhaPessoa[] {
  return linhas.filter(l => l.iniciativas === 0 && l.objetivos === 0 && l.tarefas === 0);
}
