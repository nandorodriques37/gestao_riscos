// Leituras da aba Pessoas que cruzam pessoa com tarefa: quantas tarefas abertas,
// quantas vagas do Agora e quem não carrega nada. Funções puras — a régua de
// "aberta" e de vaga é a da fila (`filaTarefas.ts`), nunca reescrita aqui.
import type { Fila } from './filaTarefas';
import { LIMITE_AGORA, contagemNoAgora, estaAberta } from './filaTarefas';
import type { Pessoa, StoredTask } from '../types';

type TarefaDaPessoa = Pick<StoredTask, 'status' | 'dono_id' | 'prazo' | 'triagem' | 'risco_id'> & { fila?: Fila | null };

export interface TrabalhoDaPessoa {
  abertas: number;
  /** Tarefas abertas no Agora (0 a 3). */
  agora: number;
  /** Vagas do Agora que sobram. */
  vagas: number;
  /** O Agora está no limite. */
  cheio: boolean;
}

/** O trabalho aberto de UMA pessoa. Tarefa sem `dono_id` não é de ninguém — a mesma régua de `saudeTrabalho`. */
export function trabalhoDaPessoa(tarefas: readonly TarefaDaPessoa[], pessoaId: string): TrabalhoDaPessoa {
  const abertas = tarefas.filter(t => t.dono_id === pessoaId && estaAberta(t)).length;
  const agora = contagemNoAgora(tarefas, pessoaId);
  return { abertas, agora, vagas: Math.max(0, LIMITE_AGORA - agora), cheio: agora >= LIMITE_AGORA };
}

/** O que a pessoa carrega, para decidir se cabe na linha recolhida. */
export interface CargaDaLinha {
  pessoa: Pessoa;
  iniciativasAtivas: number;
  objetivos: number;
  tarefasAbertas: number;
}

/**
 * Quem não tem iniciativa ativa, objetivo nem tarefa aberta. Vai para a linha
 * "N pessoas sem iniciativa nem tarefa aberta" — não some: continua um clique
 * adiante, e a ficha segue acessível pela paleta e pela mesclagem.
 */
export function pessoasSemTrabalho(linhas: readonly CargaDaLinha[]): Pessoa[] {
  return linhas
    .filter(l => l.iniciativasAtivas === 0 && l.objetivos === 0 && l.tarefasAbertas === 0)
    .map(l => l.pessoa);
}
