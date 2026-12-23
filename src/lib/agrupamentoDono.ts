import type { Pessoa } from '../types';
import type { EnrichedTaskRow } from './taskRows';
import { LIMITE_AGORA } from './filaTarefas';
import { chaveDoNome } from './nomes';

/**
 * Tarefas agrupadas por quem responde — a mesma pergunta na Lista e no Quadro.
 *
 * "Sem dono" é `dono_id` nulo, a régua de `saudeTrabalho`: o título da aba diz
 * "N sem dono" e o grupo tem de ter o mesmo N. Linha legada que só tem o texto
 * congelado em `responsavel` cai aqui de propósito — ninguém ainda assumiu a
 * ficha, e agrupá-la pelo texto criaria um segundo "Derylson" ao lado do real.
 */
export const SEM_DONO = '__sem_dono__';

/**
 * O que a faixa de um grupo da Lista precisa saber — a mesma forma para o grupo
 * por pessoa (`GrupoDono`), por fila, por frente e a seção da Semana, para
 * `GrupoTarefas` ler todos do mesmo jeito.
 */
export interface ResumoGrupo {
  id: string;
  nome: string;
  semDono: boolean;
  /** Pessoa inativa que ainda segura trabalho — a tela avisa. */
  inativa: boolean;
  /** Na ordem em que chegaram: quem ordena é a tabela, não o grupo. */
  linhas: EnrichedTaskRow[];
  /** Contagens sobre trabalho aberto (fora Concluída e Cancelada). */
  abertas: number;
  atrasadas: number;
  /** Mitigações de risco crítico ainda abertas (sinal `risco_critico`). */
  riscoCritico: number;
  aFazer: number;
  emAndamento: number;
  concluidas: number;
}

/** Vagas do Agora de uma pessoa — ocupadas e limite, contadas no quadro TODO. */
export interface VagasAgora {
  ocupadas: number;
  limite: number;
  /** Quantas ainda cabem (nunca negativo). */
  vagas: number;
  cheio: boolean;
  /**
   * Passou do limite. O servidor recusa a 4ª pela API, mas carga que entrou
   * por fora dela chegou a 9 de 3 — e "cheio" escondia esse número.
   */
  excedido: boolean;
}

export function vagasDoAgora(ocupadas: number): VagasAgora {
  return {
    ocupadas, limite: LIMITE_AGORA,
    vagas: Math.max(0, LIMITE_AGORA - ocupadas),
    cheio: ocupadas >= LIMITE_AGORA,
    excedido: ocupadas > LIMITE_AGORA,
  };
}

export interface GrupoDono extends ResumoGrupo {
  /** `pessoas.id`, ou `SEM_DONO`. */
  id: string;
  /** Agora da pessoa; nulo no grupo "Sem dono" — sem dono não há vaga. */
  agora: VagasAgora | null;
}

export function aberta(row: EnrichedTaskRow): boolean {
  return row.normSt !== 'Concluída' && row.normSt !== 'Cancelada';
}

/** A que grupo a linha pertence. */
export function grupoDaLinha(row: EnrichedTaskRow): string {
  return row.task.dono_id ?? SEM_DONO;
}

const excesso = (g: GrupoDono) => (g.agora?.excedido ? g.agora.ocupadas : 0);

/**
 * Ordem: quem mais passou do limite do Agora, depois mais atrasadas, mais
 * mitigações de risco crítico e nome. É a ordem da reunião, a mesma na Lista, no
 * Quadro e no seletor da Semana. "Sem dono" sempre por último — é um balde, não uma pessoa, e no topo esconderia
 * quem está devendo.
 */
function comparar(a: GrupoDono, b: GrupoDono): number {
  if (a.semDono !== b.semDono) return a.semDono ? 1 : -1;
  return excesso(b) - excesso(a)
    || b.atrasadas - a.atrasadas
    || b.riscoCritico - a.riscoCritico
    || a.nome.localeCompare(b.nome, 'pt-BR');
}

/**
 * Um grupo por dono presente em `rows`. Grupo vazio não existe.
 *
 * `todas` é o quadro inteiro, antes de busca e filtros: as vagas do Agora são
 * da pessoa, não da tela. Com o filtro mostrando só "A fazer", o Agora
 * apareceria vazio mesmo cheio, e o botão de mover para lá viraria um 422.
 */
export function agruparPorDono(
  rows: EnrichedTaskRow[], pessoas: Pessoa[], todas: readonly EnrichedTaskRow[] = rows,
): GrupoDono[] {
  const noAgora = new Map<string, number>();
  for (const r of todas) {
    if (r.fila === 'agora' && aberta(r) && r.task.dono_id) {
      noAgora.set(r.task.dono_id, (noAgora.get(r.task.dono_id) ?? 0) + 1);
    }
  }
  const pessoaPorId = new Map(pessoas.map(p => [p.id, p]));
  const grupos = new Map<string, GrupoDono>();

  for (const row of rows) {
    const id = grupoDaLinha(row);
    let g = grupos.get(id);
    if (!g) {
      const pessoa = id === SEM_DONO ? undefined : pessoaPorId.get(id);
      g = {
        id,
        nome: id === SEM_DONO ? 'Sem dono' : pessoa?.nome ?? (row.dono || 'Pessoa sem ficha'),
        semDono: id === SEM_DONO,
        inativa: pessoa != null && !pessoa.ativo,
        linhas: [],
        agora: id === SEM_DONO ? null : vagasDoAgora(noAgora.get(id) ?? 0),
        abertas: 0, atrasadas: 0, riscoCritico: 0, aFazer: 0, emAndamento: 0, concluidas: 0,
      };
      grupos.set(id, g);
    }
    g.linhas.push(row);
    if (row.normSt === 'Concluída') g.concluidas++;
    if (!aberta(row)) continue;
    g.abertas++;
    if (row.normSt === 'Em andamento') g.emAndamento++;
    else g.aFazer++;
    if (row.atrasada) g.atrasadas++;
    if (row.sinais.includes('risco_critico')) g.riscoCritico++;
  }

  return [...grupos.values()].sort(comparar);
}

/** Uma opção do filtro de pessoas. */
export interface OpcaoDono {
  id: string;
  nome: string;
  semDono: boolean;
  /** Trabalho aberto dessa pessoa em todo o quadro, antes de qualquer recorte. */
  abertas: number;
}

/**
 * Quem pode ser marcado no filtro: toda pessoa ativa, mais a inativa que ainda
 * tem tarefa, mais "Sem dono" quando há linha sem dono. Em ordem alfabética,
 * com "Sem dono" no fim — no filtro se procura pelo nome, não pela urgência.
 */
export function opcoesDeDono(rows: EnrichedTaskRow[], pessoas: Pessoa[]): OpcaoDono[] {
  const abertasPor = new Map<string, number>();
  const presentes = new Set<string>();
  for (const row of rows) {
    const id = grupoDaLinha(row);
    presentes.add(id);
    if (aberta(row)) abertasPor.set(id, (abertasPor.get(id) ?? 0) + 1);
  }

  const opcoes: OpcaoDono[] = pessoas
    .filter(p => p.ativo || presentes.has(p.id))
    .map(p => ({ id: p.id, nome: p.nome, semDono: false, abertas: abertasPor.get(p.id) ?? 0 }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  if (presentes.has(SEM_DONO)) {
    opcoes.push({ id: SEM_DONO, nome: 'Sem dono', semDono: true, abertas: abertasPor.get(SEM_DONO) ?? 0 });
  }
  return opcoes;
}

/**
 * Recorte do filtro de pessoas. Lista vazia = sem recorte (todas), a mesma
 * convenção do filtro de status — senão "Limpar" esvaziaria a tela.
 */
export function filtrarPorDono(rows: EnrichedTaskRow[], selecionados: readonly string[]): EnrichedTaskRow[] {
  if (selecionados.length === 0) return rows;
  const sel = new Set(selecionados);
  return rows.filter(row => sel.has(grupoDaLinha(row)));
}

/**
 * Marca ou desmarca uma pessoa no filtro.
 *
 * Lista vazia quer dizer "todas", e a tela mostra todas as caixas marcadas.
 * Desmarcar uma, então, é "todas menos ela"; e marcar a última que faltava
 * volta à lista vazia — senão o filtro ficaria preso numa lista completa que
 * deixa de fora quem entrar no cadastro depois.
 */
export function alternarDono(
  selecionados: readonly string[], id: string, todos: readonly string[],
): string[] {
  const atual = selecionados.length === 0 ? [...todos] : selecionados.filter(s => todos.includes(s));
  const proxima = atual.includes(id) ? atual.filter(s => s !== id) : [...atual, id];
  return todos.every(t => proxima.includes(t)) ? [] : proxima;
}

/**
 * A ficha de quem está usando o app, para "Só as minhas". Casa o nome de autor
 * com a ficha ignorando acento e caixa (`chaveDoNome`), como o resto do app.
 * Nulo quando o autor não tem ficha — a tela então não oferece o atalho.
 */
export function pessoaDoAutor(autor: string, pessoas: Pessoa[]): Pessoa | null {
  const chave = chaveDoNome(autor);
  if (!chave) return null;
  return pessoas.find(p => chaveDoNome(p.nome) === chave) ?? null;
}
