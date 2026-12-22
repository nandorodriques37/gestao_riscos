import type { EnrichedTaskRow } from './taskRows';
import { aberta, vagasDoAgora, type ResumoGrupo, type VagasAgora } from './agrupamentoDono';
import { compararNaFaixa } from './agrupamentoFila';
import { plural } from './portfolioLabels';
import { comFalta } from './recorteTarefas';
import type { TituloComAlarme } from './tarefasTitulo';

/**
 * "Minha semana": o que é de quem usa o app, em cinco seções, nesta ordem:
 *
 * - **Agora** — o que a pessoa se comprometeu a fazer já (até 3). Aparece
 *   mesmo vazia: é o lugar onde se põe a próxima.
 * - **Atrasadas** — prazo vencido, fora do Agora.
 * - **Vence em 7 dias** — o sinal `vence_7d`, fora do Agora.
 * - **Aguardam de você** — abertas com "Quem aguarda" preenchido, que não
 *   caíram em nenhuma das três: alguém espera, mesmo sem data apertando.
 * - **Sem prazo** — o resto que não tem data. A faixa do check-in cobra essas, e
 *   sem a seção a tela pedia 14 e mostrava 6. Não é da semana: fica à vista e
 *   fora da conta do título.
 *
 * Uma linha mora numa seção só, na primeira que servir: o Agora vence as outras,
 * e atrasada não "vence em 7 dias". As réguas são as da Lista (`atrasada`, `sinais`), nunca
 * uma conta própria — o número daqui bate com o de lá.
 */
const SECOES = ['agora', 'atrasadas', 'vence', 'aguardam', 'sem_prazo'] as const;
export type IdSecaoSemana = typeof SECOES[number];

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
  sem_prazo: 'Sem prazo',
};

function secaoDaLinha(row: EnrichedTaskRow): IdSecaoSemana | null {
  if (!aberta(row)) return null;
  if (row.fila === 'agora') return 'agora';
  if (row.atrasada) return 'atrasadas';
  if (row.sinais.includes('vence_7d')) return 'vence';
  if (row.task.quem_aguarda?.trim()) return 'aguardam';
  if (comFalta(row, 'semPrazo')) return 'sem_prazo';
  return null;
}

export function montarSemana(rows: readonly EnrichedTaskRow[], donoId: string): GrupoSemana[] {
  const grupos = new Map<IdSecaoSemana, GrupoSemana>();
  for (const id of SECOES) {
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
export function tituloDaSemana(grupos: readonly GrupoSemana[]): TituloComAlarme {
  const total = grupos.reduce((s, g) => s + (g.id === 'sem_prazo' ? 0 : g.linhas.length), 0);
  if (total === 0) return { antes: 'Sua semana está livre', alarme: '', depois: '' };
  const tarefas = `Sua semana: ${plural(total, 'tarefa', 'tarefas')}`;
  // Atrasada no Agora também conta: o título fala da semana, não da seção.
  const atrasadas = grupos.reduce((s, g) => s + g.atrasadas, 0);
  return atrasadas > 0
    ? { antes: `${tarefas}, `, alarme: plural(atrasadas, 'atrasada', 'atrasadas'), depois: '' }
    : { antes: tarefas, alarme: '', depois: '' };
}
