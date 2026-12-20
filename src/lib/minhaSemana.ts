import type { EnrichedTaskRow } from './taskRows';
import { aberta, vagasDoAgora, type ResumoGrupo, type VagasAgora } from './agrupamentoDono';
import { compararNaFaixa } from './agrupamentoFila';
import { plural } from './portfolioLabels';

/**
 * "Minha semana": o que é de quem usa o app e pede atenção nos próximos dias,
 * em três seções, nesta ordem:
 *
 * - **Agora** — o que a pessoa se comprometeu a fazer já (até 3). Aparece
 *   mesmo vazia: é o lugar onde se põe a próxima.
 * - **Atrasadas** — prazo vencido, fora do Agora.
 * - **Vence em 7 dias** — o sinal `vence_7d`, fora do Agora.
 * - **Aguardam de você** — abertas com "Quem aguarda" preenchido, que não
 *   caíram em nenhuma das três: alguém espera, mesmo sem data apertando.
 *
 * Uma linha mora numa seção só: o Agora vence as outras duas, e atrasada não
 * "vence em 7 dias". As réguas são as da Lista (`atrasada`, `sinais`), nunca
 * uma conta própria — o número daqui bate com o de lá.
 */
export type IdSecaoSemana = 'agora' | 'atrasadas' | 'vence' | 'aguardam';

export interface GrupoSemana extends ResumoGrupo {
  id: IdSecaoSemana;
  tipoGrupo: 'semana';
  /** Dono da semana (`pessoas.id`): o "Escolher 3" do Agora precisa dele. */
  donoId: string;
  /** Só na seção Agora. */
  agora: VagasAgora | null;
  semDonoN: 0;
}

const NOME_SECAO: Record<IdSecaoSemana, string> = {
  agora: 'Agora',
  atrasadas: 'Atrasadas',
  vence: 'Vence em 7 dias',
  aguardam: 'Aguardam de você',
};

function secaoDaLinha(row: EnrichedTaskRow): IdSecaoSemana | null {
  if (!aberta(row)) return null;
  if (row.fila === 'agora') return 'agora';
  if (row.atrasada) return 'atrasadas';
  if (row.sinais.includes('vence_7d')) return 'vence';
  if (row.task.quem_aguarda?.trim()) return 'aguardam';
  return null;
}

export function montarSemana(rows: readonly EnrichedTaskRow[], donoId: string): GrupoSemana[] {
  const grupos = new Map<IdSecaoSemana, GrupoSemana>();
  for (const id of ['agora', 'atrasadas', 'vence', 'aguardam'] as const) {
    grupos.set(id, {
      id, tipoGrupo: 'semana', donoId, nome: NOME_SECAO[id],
      semDono: false, inativa: false, linhas: [], semDonoN: 0,
      agora: null,
      abertas: 0, atrasadas: 0, riscoCritico: 0, aFazer: 0, emAndamento: 0, concluidas: 0,
    });
  }
  for (const row of rows) {
    if (row.task.dono_id !== donoId) continue;
    const id = secaoDaLinha(row);
    if (!id) continue;
    const g = grupos.get(id)!;
    g.linhas.push(row);
    g.abertas++;
    if (row.normSt === 'Em andamento') g.emAndamento++;
    else g.aFazer++;
    if (row.atrasada) g.atrasadas++;
    if (row.sinais.includes('risco_critico')) g.riscoCritico++;
  }
  const agora = grupos.get('agora')!;
  agora.agora = vagasDoAgora(agora.linhas.length);
  for (const g of grupos.values()) g.linhas.sort(compararNaFaixa);
  // O Agora fica mesmo vazio (é onde se cria a próxima); as outras só com linha.
  return [...grupos.values()].filter(g => g.id === 'agora' || g.linhas.length > 0);
}

/** O título da vista afirma o achado, como o resto do app. */
export function tituloDaSemana(grupos: readonly GrupoSemana[]): { texto: string; destaque: boolean } {
  const n = (id: IdSecaoSemana) => grupos.find(g => g.id === id)?.linhas.length ?? 0;
  const total = n('agora') + n('atrasadas') + n('vence') + n('aguardam');
  if (total === 0) return { texto: 'Sua semana está livre', destaque: false };
  // Atrasada no Agora também conta: o título fala da semana, não da seção.
  const atrasadas = grupos.reduce((s, g) => s + g.atrasadas, 0);
  if (atrasadas > 0) {
    return {
      texto: `Sua semana: ${plural(total, 'tarefa', 'tarefas')}, ${plural(atrasadas, 'atrasada', 'atrasadas')}`,
      destaque: true,
    };
  }
  return { texto: `Sua semana: ${plural(total, 'tarefa', 'tarefas')}`, destaque: false };
}
