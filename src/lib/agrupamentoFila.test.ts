import { describe, it, expect } from 'vitest';
import type { Pessoa, StoredRiskRecord, StoredTask } from '../types';
import { buildTaskRows } from './taskRows';
import { agruparListaPorFila, colunasDaFila, compararPorFila } from './agrupamentoFila';

function tarefa(p: Partial<StoredTask> = {}): StoredTask {
  return {
    id: 't1', tipo: '', tarefa: 'Fazer algo', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [],
    ...p,
  };
}

const RISCO_CRITICO = { id: 'rc', risco: 'Ruptura', probab: 4, impact: 4 } as unknown as StoredRiskRecord;
const PESSOAS = [{ id: 'p1', nome: 'João', ativo: true }] as unknown as Pessoa[];

function linhas(tasks: StoredTask[]) {
  return buildTaskRows(tasks, { riscos: [RISCO_CRITICO], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });
}

const ids = (g: { linhas: { task: StoredTask }[] }) => g.linhas.map(r => r.task.id);

describe('agruparListaPorFila', () => {
  it('Agora · Próximo · Depois, nessa ordem, e só as faixas que têm linha', () => {
    const grupos = agruparListaPorFila(linhas([
      tarefa({ id: 'a', fila: 'depois' }),
      tarefa({ id: 'b', fila: 'agora', dono_id: 'p1' }),
    ]));
    expect(grupos.map(g => g.id)).toEqual(['agora', 'depois']);
    expect(grupos.map(g => g.nome)).toEqual(['Agora', 'Depois']);
  });

  it('dentro da faixa: mais sinais primeiro, depois prazo mais próximo, sem prazo no fim', () => {
    const [g] = agruparListaPorFila(linhas([
      tarefa({ id: 'semprazo', fila: 'proximo' }),
      tarefa({ id: 'longe', fila: 'proximo', prazo: '2026-12-30' }),
      tarefa({ id: 'perto', fila: 'proximo', prazo: '2026-12-10' }),
      tarefa({ id: 'vence', fila: 'proximo', prazo: '2026-11-25' }),
      tarefa({ id: 'critica', fila: 'proximo', risco_id: 'rc' }),
      tarefa({ id: 'atrasada', fila: 'proximo', prazo: '2026-11-01' }),
    ]));
    // atrasada (4) > vence em 7 dias (2) > risco crítico (1) > sem sinal por prazo.
    expect(ids(g)).toEqual(['atrasada', 'vence', 'critica', 'perto', 'longe', 'semprazo']);
  });

  it('sem `ordenar` mantém a ordem recebida (quem pediu "Prazo" no cabeçalho)', () => {
    const [g] = agruparListaPorFila(linhas([
      tarefa({ id: 'x', fila: 'depois' }),
      tarefa({ id: 'y', fila: 'depois', prazo: '2026-11-01' }),
    ]), { ordenar: false });
    expect(ids(g)).toEqual(['x', 'y']);
  });

  it('conta na tela, atrasadas, risco crítico e sem dono por faixa', () => {
    const [g] = agruparListaPorFila(linhas([
      tarefa({ id: 'a', fila: 'proximo', prazo: '2026-11-01', dono_id: 'p1' }),
      tarefa({ id: 'b', fila: 'proximo', risco_id: 'rc' }),
      tarefa({ id: 'c', fila: 'proximo', status: 'Em andamento', dono_id: 'p1' }),
    ]));
    expect(g).toMatchObject({
      abertas: 3, atrasadas: 1, riscoCritico: 1, semDonoN: 1,
      aFazer: 2, emAndamento: 1,
    });
    expect(g.linhas).toHaveLength(3);
  });

  it('concluída e cancelada vão para "Encerradas", no fim, sem importar a fila gravada', () => {
    const grupos = agruparListaPorFila(linhas([
      tarefa({ id: 'a', fila: 'agora', status: 'Concluída', dono_id: 'p1' }),
      tarefa({ id: 'b', fila: 'depois', status: 'Cancelada' }),
      tarefa({ id: 'c', fila: 'agora', dono_id: 'p1' }),
    ]));
    expect(grupos.map(g => g.id)).toEqual(['agora', 'encerradas']);
    expect(ids(grupos[0])).toEqual(['c']);
    expect(ids(grupos[1]).sort()).toEqual(['a', 'b']);
    expect(grupos[1]).toMatchObject({ concluidas: 1, abertas: 0 });
  });
});

describe('compararPorFila e colunasDaFila', () => {
  it('a faixa vem antes de qualquer sinal', () => {
    const [urgente, calma] = linhas([
      tarefa({ id: 'u', fila: 'depois', prazo: '2026-11-01' }),
      tarefa({ id: 'c', fila: 'agora', dono_id: 'p1' }),
    ]);
    expect(compararPorFila(urgente, calma)).toBeGreaterThan(0);
  });

  it('o Quadro tem sempre as três faixas, só com abertas; encerradas à parte', () => {
    const colunas = colunasDaFila(linhas([
      tarefa({ id: 'e', fila: 'depois', status: 'Concluída' }),
      tarefa({ id: 'a', fila: 'depois' }),
    ]));
    expect(Object.keys(colunas)).toEqual(['agora', 'proximo', 'depois', 'encerradas']);
    expect(colunas.agora).toEqual([]);
    expect(colunas.depois.map(r => r.task.id)).toEqual(['a']);
    expect(colunas.encerradas.map(r => r.task.id)).toEqual(['e']);
  });
});
