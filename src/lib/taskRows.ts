import type { Iniciativa, Pessoa, StoredRiskRecord, StoredTask } from '../types';
import { normTaskStatus } from './taskCalculations';
import { computeScore, scoreTier } from './calculations';
import { ehFila, sinaisDaTarefa, type Fila, type SinalFila } from './filaTarefas';
import { tempoParado, type TempoParado } from './tempoParado';

/**
 * De onde a linha veio, quando ela é mitigação de risco.
 *
 * Existe porque o quadro passou a mostrar as duas coisas na mesma lista: o
 * cartão precisa dizer, sem abrir nada, que aquela entrega está segurando um
 * risco — e qual.
 */
export interface VinculoDaLinha {
  riscoId: string;
  /** Texto do risco. Vazio enquanto o registro não chegou, ou se ele sumiu. */
  risco: string;
  /**
   * O risco não existe mais — `risco_id` aponta para registro apagado.
   *
   * Não é o mesmo que `risco` vazio: o quadro pinta antes de os riscos
   * carregarem, e nessa janela toda linha vinculada pareceria órfã. Dizer
   * "risco excluído" para 50 linhas por meio segundo é mentira, não atraso.
   */
  orfa: boolean;
  /** Faixa de criticidade do risco, para o acento do chip. */
  tier: string;
  /** Nome da iniciativa que executa esta mitigação, quando há uma. */
  iniciativa: string | null;
  iniciativaId: string | null;
  /** Controle contínuo: não tem prazo e nunca está atrasado. */
  rotina: boolean;
}

export interface EnrichedTaskRow {
  idx: number;
  /** Tarefa como veio do banco — a tabela e o quadro também mostram os anexos. */
  task: StoredTask;
  /** Faixa de execução. Valor desconhecido no banco cai em 'depois'. */
  fila: Fila;
  /**
   * O que o sistema já sabe sobre a urgência da linha, sem ninguém preencher:
   * atrasada, vence em 7 dias, mitiga risco crítico. Substitui a nota GUT.
   */
  sinais: SinalFila[];
  /** Dias até o prazo quando ele vence em até 7 dias (0 = hoje); senão nulo. */
  venceEmDias: number | null;
  normSt: string;
  /** Nulo = tarefa livre. */
  vinculo: VinculoDaLinha | null;
  /**
   * Quem responde. Sai de `dono_id` — pessoa de verdade — e só cai no
   * `responsavel` congelado quando a linha ainda não foi convertida.
   */
  dono: string;
  /** Prazo vencido e trabalho ainda aberto. Rotina nunca atrasa. */
  atrasada: boolean;
  /** "há 12 dias no Agora" quando passa do normal da fila (`tempoParado`). */
  parado: TempoParado | null;
}

/** Iniciais do responsável (até 2 palavras) para o avatar — usado na tabela e no card. */
export function initials(nome: string): string {
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

/** O que a linha precisa saber sobre o resto do app para se descrever. */
export interface ContextoDoQuadro {
  riscos: StoredRiskRecord[];
  iniciativas: Iniciativa[];
  pessoas: Pessoa[];
  /** Injetável para o teste não depender do calendário. */
  hoje?: string;
  /** Relógio do "há N dias na fila"; nos testes, fixo. */
  agora?: Date;
}

const VAZIO: ContextoDoQuadro = { riscos: [], iniciativas: [], pessoas: [] };

/** Dias entre o prazo e hoje, para o rótulo dizer o tamanho do atraso. */
export function diasDeAtraso(prazo: string, hoje: string = hojeISO()): number {
  const ms = Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${prazo}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86400000));
}

/** Dias de hoje até o prazo (0 = vence hoje); negativo se já venceu. */
export function diasAteVencer(prazo: string, hoje: string = hojeISO()): number {
  const ms = Date.parse(`${prazo}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

function hojeISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function buildTaskRows(
  tasks: StoredTask[], ctx: ContextoDoQuadro = VAZIO,
): EnrichedTaskRow[] {
  const riscoPorId = new Map(ctx.riscos.map(r => [r.id, r]));
  const iniciativaPorId = new Map(ctx.iniciativas.map(i => [i.id, i.nome]));
  const pessoaPorId = new Map(ctx.pessoas.map(p => [p.id, p.nome]));
  const hoje = ctx.hoje ?? hojeISO();
  const scoreDoRisco = (riscoId: string) => {
    const r = riscoPorId.get(riscoId);
    return r ? computeScore(r) : null;
  };

  return tasks.map((task, idx) => {
    const normSt = normTaskStatus(task.status);
    const risco = task.risco_id ? riscoPorId.get(task.risco_id) : undefined;
    const rotina = task.triagem === 'rotina';

    const vinculo: VinculoDaLinha | null = task.risco_id
      ? {
        riscoId: task.risco_id,
        risco: risco?.risco ?? '',
        // Linha vinculada só existe se houver risco: lista vazia é
        // carregamento, não exclusão.
        orfa: !risco && ctx.riscos.length > 0,
        tier: scoreTier(risco ? computeScore(risco) : null),
        iniciativa: task.iniciativa_id ? iniciativaPorId.get(task.iniciativa_id) ?? null : null,
        iniciativaId: task.iniciativa_id,
        rotina,
      }
      : null;

    // Pessoa primeiro: `responsavel` é o texto congelado de antes da
    // conversão, e ficaria mentindo assim que alguém trocasse o dono.
    const dono = (task.dono_id ? pessoaPorId.get(task.dono_id) ?? '' : '')
      || task.responsavel;

    const aberta = normSt !== 'Concluída' && normSt !== 'Cancelada';
    const sinais = sinaisDaTarefa(task, scoreDoRisco, hoje);
    return {
      idx,
      task,
      fila: ehFila(task.fila) ? task.fila : 'depois',
      sinais,
      venceEmDias: sinais.includes('vence_7d') && task.prazo ? diasAteVencer(task.prazo, hoje) : null,
      normSt,
      vinculo,
      dono,
      atrasada: !rotina && aberta && !!task.prazo && task.prazo < hoje,
      parado: tempoParado({ fila: ehFila(task.fila) ? task.fila : 'depois', fila_desde: task.fila_desde, rotina, aberta }, ctx.agora),
    };
  });
}
