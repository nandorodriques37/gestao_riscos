import { describe, it, expect } from 'vitest';
import type { StoredTask } from '../types';
import { buildTaskRows } from './taskRows';
import { SEM_FRENTE, agruparPorFrente, frenteDaLinha } from './agrupamentoFrente';

function tarefa(p: Partial<StoredTask> = {}): StoredTask {
  return {
    id: 't1', tipo: '', tarefa: 'Fazer algo', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [],
    ...p,
  };
}

const linhas = (tasks: StoredTask[]) => buildTaskRows(tasks, { riscos: [], iniciativas: [], pessoas: [], hoje: '2026-11-23' });

describe('agruparPorFrente', () => {
  it('casa grafias pela chave e escreve como a maioria escreve', () => {
    const grupos = agruparPorFrente(linhas([
      tarefa({ id: 'a', tipo: 'MELHORIA' }),
      tarefa({ id: 'b', tipo: 'Melhoria' }),
      tarefa({ id: 'c', tipo: 'Melhoria ' }),
    ]));
    expect(grupos).toHaveLength(1);
    expect(grupos[0].nome).toBe('Melhoria');
    expect(grupos[0].linhas).toHaveLength(3);
  });

  it('"Sem frente" vai por último; antes, quem tem atrasada', () => {
    const grupos = agruparPorFrente(linhas([
      tarefa({ id: 'a', tipo: '' }),
      tarefa({ id: 'b', tipo: 'Apps' }),
      tarefa({ id: 'c', tipo: 'Processos', prazo: '2026-11-01' }),
    ]));
    expect(grupos.map(g => g.nome)).toEqual(['Processos', 'Apps', 'Sem frente']);
    expect(grupos[2].id).toBe(SEM_FRENTE);
    expect(grupos[0].atrasadas).toBe(1);
  });

  it('dentro do grupo: abertas por fila, encerradas no fim', () => {
    const [g] = agruparPorFrente(linhas([
      tarefa({ id: 'feita', tipo: 'Apps', status: 'Concluída', fila: 'agora' }),
      tarefa({ id: 'depois', tipo: 'Apps', fila: 'depois' }),
      tarefa({ id: 'agora', tipo: 'Apps', fila: 'agora', dono_id: 'p1' }),
    ]));
    expect(g.linhas.map(r => r.task.id)).toEqual(['agora', 'depois', 'feita']);
    expect(g.abertas).toBe(2);
    expect(g.semDonoN).toBe(1);
  });

  it('frenteDaLinha: tipo em branco é sem frente', () => {
    expect(frenteDaLinha({ task: tarefa({ tipo: '  ' }) })).toBe(SEM_FRENTE);
    expect(frenteDaLinha({ task: tarefa({ tipo: 'Transferências' }) })).toBe('transferencias');
  });
});
