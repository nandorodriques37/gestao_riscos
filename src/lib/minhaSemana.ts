import type { Pessoa } from '../types';
import type { EnrichedTaskRow } from './taskRows';
import { aberta, agruparPorDono, vagasDoAgora, type GrupoDono, type ResumoGrupo, type VagasAgora } from './agrupamentoDono';
import { compararNaFaixa } from './agrupamentoFila';
import { nomeCurto } from './nomes';
import { plural } from './portfolioLabels';
import { comFalta } from './recorteTarefas';
import type { TituloComAlarme } from './tarefasTitulo';

/**
 * A semana de UMA pessoa (quem usa o app ou, no 1:1, quem se escolher), em seis
 * seções, nesta ordem:
 *
 * - **Agora** — o que a pessoa se comprometeu a fazer já (até 3). Aparece
 *   mesmo vazia: é o lugar onde se põe a próxima.
 * - **Atrasadas** — prazo vencido, fora do Agora.
 * - **Vence em 7 dias** — o sinal `vence_7d`, fora do Agora.
 * - **Aguardam de você** (ou "de Bruno") — abertas com "Quem aguarda"
 *   preenchido, que não caíram em nenhuma das três: alguém espera, mesmo sem
 *   data apertando.
 * - **Sem prazo** — o resto que não tem data. A faixa do check-in cobra essas, e
 *   sem a seção a tela pedia 14 e mostrava 6. Não é da semana: fica à vista e
 *   fora da conta do título.
 * - **Mais adiante** — o que sobra: prazo além dos 7 dias (e a rotina, que não
 *   tem prazo). Também fora da conta. Sem ela a tarefa sumia sem aviso, e as
 *   linhas da Semana não somavam as abertas da pessoa.
 *
 * Toda aberta da pessoa mora numa seção, e numa só, na primeira que servir: o
 * Agora vence as outras, e atrasada não "vence em 7 dias". As réguas são as da
 * Lista (`atrasada`, `sinais`), nunca uma conta própria — o número daqui bate com
 * o de lá.
 */
const SECOES = ['agora', 'atrasadas', 'vence', 'aguardam', 'sem_prazo', 'mais_adiante'] as const;
/** À vista, mas fora da conta do título: não é desta semana. */
const FORA: readonly string[] = ['sem_prazo', 'mais_adiante'];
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
  mais_adiante: 'Mais adiante',
};

function secaoDaLinha(row: EnrichedTaskRow): IdSecaoSemana | null {
  if (!aberta(row)) return null;
  if (row.fila === 'agora') return 'agora';
  if (row.atrasada) return 'atrasadas';
  if (row.sinais.includes('vence_7d')) return 'vence';
  if (row.task.quem_aguarda?.trim()) return 'aguardam';
  if (comFalta(row, 'semPrazo')) return 'sem_prazo';
  return 'mais_adiante';
}

/** `de` é o nome curto da pessoa; nulo quando a semana é de quem usa o app. */
export function montarSemana(rows: readonly EnrichedTaskRow[], donoId: string, de: string | null = null): GrupoSemana[] {
  const grupos = new Map<IdSecaoSemana, GrupoSemana>();
  for (const id of SECOES) {
    grupos.set(id, {
      id, tipoGrupo: 'semana', donoId, nome: id === 'aguardam' && de ? `Aguardam de ${de}` : NOME_SECAO[id],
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

const quantas = (grupos: readonly GrupoSemana[], id: IdSecaoSemana) => grupos.find(g => g.id === id)?.linhas.length ?? 0;

/** O título da vista afirma o achado, como o resto do app. */
export function tituloDaSemana(grupos: readonly GrupoSemana[], de: string | null = null): TituloComAlarme {
  const total = grupos.reduce((s, g) => s + (FORA.includes(g.id) ? 0 : g.linhas.length), 0);
  if (total === 0) return { antes: de ? `A semana de ${de} está livre` : 'Sua semana está livre', alarme: '', depois: '' };
  const antes = de ? `${de}: ${total} na semana` : `${plural(total, 'tarefa', 'tarefas')} na sua semana`;
  // Atrasada no Agora também conta: o título fala da semana, não da seção.
  const atrasadas = grupos.reduce((s, g) => s + g.atrasadas, 0);
  if (atrasadas === 0) return { antes, alarme: '', depois: '' };
  // "3 tarefas, 1 atrasada" se lia como soma: as atrasadas são parte do total.
  const alarme = atrasadas < total ? `${atrasadas} ${atrasadas === 1 ? 'delas atrasada' : 'delas atrasadas'}`
    : total === 1 ? 'já atrasada' : 'todas atrasadas';
  return { antes: `${antes}, `, alarme, depois: '' };
}

/** O que está à vista e o título não conta. Lê-se depois dele: "3 na semana", "Fora dela: …". */
export function apoioDaSemana(grupos: readonly GrupoSemana[]): string {
  const semPrazo = quantas(grupos, 'sem_prazo');
  const adiante = quantas(grupos, 'mais_adiante');
  const partes = [semPrazo > 0 && `${semPrazo} sem prazo`, adiante > 0 && `${adiante} adiante`].filter(Boolean);
  if (partes.length > 0) return `Fora dela: ${partes.join(', ')}.`;
  return grupos.some(g => g.linhas.length > 0) ? 'Tudo o que está aberto cabe na semana.' : 'Nenhuma tarefa aberta.';
}

/** Uma pessoa no seletor da Semana e o que há para tratar com ela. */
export interface PessoaDaSemana {
  id: string;
  nome: string;
  situacao: string;
  alerta: boolean;
}

function situacaoDe(g: GrupoDono | undefined): Pick<PessoaDaSemana, 'situacao' | 'alerta'> {
  if (!g) return { situacao: 'nada aberto', alerta: false };
  if (g.agora?.excedido) return { situacao: `${g.agora.ocupadas} de ${g.agora.limite} no Agora`, alerta: true };
  if (g.atrasadas > 0) return { situacao: plural(g.atrasadas, 'atrasada', 'atrasadas'), alerta: true };
  const semPrazo = g.linhas.filter(r => comFalta(r, 'semPrazo')).length;
  return { situacao: semPrazo > 0 ? `${semPrazo} sem prazo` : 'em dia', alerta: false };
}

/**
 * Quem dá para escolher: quem usa o app primeiro, depois todo mundo com tarefa
 * aberta, de quem tem mais a decidir para quem tem menos (acima do limite do
 * Agora, atrasadas, nome).
 *
 * `ordem` é a de quando a rodada de 1:1 começou e vale sobre a de agora:
 * resolver o excesso de alguém o tiraria do lugar, e "próxima pessoa" pularia
 * uma. Quem entrou depois vai para o fim; ficha que sumiu sai.
 */
export function pessoasDaSemana(
  rows: readonly EnrichedTaskRow[], pessoas: Pessoa[], autorId: string, ordem: readonly string[] = [],
): PessoaDaSemana[] {
  const grupos = agruparPorDono(rows.filter(aberta), pessoas).filter(g => !g.semDono);
  const porId = new Map(grupos.map(g => [g.id, g]));
  const excesso = (g: GrupoDono) => (g.agora?.excedido ? g.agora.ocupadas : 0);
  const porDecisao = [...grupos]
    .sort((a, b) => excesso(b) - excesso(a) || b.atrasadas - a.atrasadas || a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(g => g.id);
  const nomes = new Map(pessoas.map(p => [p.id, p.nome]));
  return [...new Set([autorId, ...ordem, ...porDecisao])]
    .filter(id => nomes.has(id))
    .map(id => ({ id, nome: nomes.get(id)!, ...situacaoDe(porId.get(id)) }));
}

/** Como a pessoa é chamada no título: o primeiro nome, salvo quando ele se repete. */
export function nomeNaSemana(id: string, pessoas: readonly Pessoa[]): string {
  const p = pessoas.find(x => x.id === id);
  return p ? nomeCurto(p.nome, pessoas.map(x => x.nome)) : '';
}
