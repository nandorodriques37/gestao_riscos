import type { EnrichedTaskRow } from './taskRows';
import { aberta, type ResumoGrupo } from './agrupamentoDono';
import { compararPorFila } from './agrupamentoFila';
import { chaveDoNome } from './nomes';

/**
 * Agrupar por FRENTE: o tipo da tarefa ("Processos", "Apps", "Transferências")
 * visto como a frente de trabalho a que ela pertence. O tipo é texto livre, então
 * a frente casa por `chaveDoNome` — "Melhoria" e "MELHORIA" são uma frente só,
 * escrita como a maioria escreve (a mesma regra do filtro, `tiposDoRecorte`).
 */
export const SEM_FRENTE = '__sem_frente__';

export interface GrupoFrente extends ResumoGrupo {
  /** `chaveDoNome` do tipo, ou `SEM_FRENTE`. */
  id: string;
  tipoGrupo: 'frente';
  /** Linhas abertas deste grupo sem dono — pedem "Declarar dono". */
  semDonoN: number;
}

/** A frente de uma linha: a chave do tipo, ou "sem frente" quando em branco. */
export function frenteDaLinha(row: Pick<EnrichedTaskRow, 'task'>): string {
  const tipo = (row.task.tipo ?? '').trim();
  return tipo ? chaveDoNome(tipo) : SEM_FRENTE;
}

function novoGrupo(id: string): GrupoFrente {
  return {
    id, tipoGrupo: 'frente', nome: id === SEM_FRENTE ? 'Sem frente' : '',
    semDono: false, inativa: false, linhas: [], semDonoN: 0,
    abertas: 0, atrasadas: 0, riscoCritico: 0, aFazer: 0, emAndamento: 0, concluidas: 0,
  };
}

/** Atrasadas e risco crítico primeiro (o que se cobra), depois a frente maior. */
function comparar(a: GrupoFrente, b: GrupoFrente): number {
  if ((a.id === SEM_FRENTE) !== (b.id === SEM_FRENTE)) return a.id === SEM_FRENTE ? 1 : -1;
  return b.atrasadas - a.atrasadas
    || b.riscoCritico - a.riscoCritico
    || b.abertas - a.abertas
    || a.nome.localeCompare(b.nome, 'pt-BR');
}

/**
 * Um grupo por frente presente em `rows`; grupo vazio não existe. "Sem frente"
 * vai sempre por último. Com `ordenar`, dentro do grupo as abertas vêm em
 * ordem de trabalho (fila, sinais, prazo) e as encerradas depois; sem, fica a
 * ordem recebida (quem clicou num cabeçalho da tabela pediu aquela).
 */
export function agruparPorFrente(
  rows: readonly EnrichedTaskRow[], opcoes: { ordenar?: boolean } = {},
): GrupoFrente[] {
  const { ordenar = true } = opcoes;
  const grupos = new Map<string, GrupoFrente>();
  const grafias = new Map<string, Map<string, number>>();

  for (const row of rows) {
    const id = frenteDaLinha(row);
    const g = grupos.get(id) ?? novoGrupo(id);
    grupos.set(id, g);
    g.linhas.push(row);
    if (id !== SEM_FRENTE) {
      const tipo = (row.task.tipo ?? '').trim();
      const porGrafia = grafias.get(id) ?? new Map<string, number>();
      porGrafia.set(tipo, (porGrafia.get(tipo) ?? 0) + 1);
      grafias.set(id, porGrafia);
    }
    if (row.normSt === 'Concluída') g.concluidas++;
    if (!aberta(row)) continue;
    g.abertas++;
    if (row.normSt === 'Em andamento') g.emAndamento++;
    else g.aFazer++;
    if (row.atrasada) g.atrasadas++;
    if (row.sinais.includes('risco_critico')) g.riscoCritico++;
    if (!row.task.dono_id) g.semDonoN++;
  }

  for (const [id, porGrafia] of grafias) {
    grupos.get(id)!.nome = [...porGrafia.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))[0][0];
  }

  const saida = [...grupos.values()].sort(comparar);
  if (ordenar) {
    for (const g of saida) {
      g.linhas.sort((a, b) => (aberta(a) === aberta(b) ? compararPorFila(a, b) : aberta(a) ? -1 : 1));
    }
  }
  return saida;
}
