import { describe, it, expect } from 'vitest';
import type { StoredTask } from '../types';
import { buildTaskRows } from './taskRows';
import { comTipoEscolhido, mesmoTipo, naSituacao, noRecorteKpi, tiposDoRecorte } from './recorteTarefas';

function tarefa(p: Partial<StoredTask> = {}): StoredTask {
  return {
    id: 't1', tipo: '', tarefa: 'Fazer algo', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [],
    ...p,
  };
}

function linhas(tasks: StoredTask[]) {
  return buildTaskRows(tasks, { riscos: [], iniciativas: [], pessoas: [], hoje: '2026-12-20' });
}

describe('naSituacao', () => {
  const [aberta, andamento, concluida, cancelada] = linhas([
    tarefa({ id: 'a', status: 'A fazer' }),
    tarefa({ id: 'b', status: 'Em andamento' }),
    tarefa({ id: 'c', status: 'Concluída' }),
    tarefa({ id: 'd', status: 'Cancelada' }),
  ]);

  it('abertas = nem concluída nem cancelada', () => {
    expect([aberta, andamento, concluida, cancelada].map(r => naSituacao(r, 'abertas')))
      .toEqual([true, true, false, false]);
  });

  it('encerradas é o complemento; todas não recorta', () => {
    expect([aberta, andamento, concluida, cancelada].map(r => naSituacao(r, 'encerradas')))
      .toEqual([false, false, true, true]);
    expect([aberta, concluida].every(r => naSituacao(r, 'todas'))).toBe(true);
  });
});

describe('noRecorteKpi (mesma régua de saudeTrabalho)', () => {
  it('atrasada: aberta, com prazo vencido, nunca rotina', () => {
    const rs = linhas([
      tarefa({ id: 'v', prazo: '2026-12-01' }),
      tarefa({ id: 'r', prazo: '2026-12-01', triagem: 'rotina' }),
      tarefa({ id: 'c', prazo: '2026-12-01', status: 'Concluída' }),
      tarefa({ id: 'f', prazo: '2026-12-30' }),
    ]);
    expect(rs.filter(r => noRecorteKpi(r, 'atrasadas')).map(r => r.task.id)).toEqual(['v']);
  });

  it('sem dono: aberta e sem dono_id, mesmo com texto legado em responsavel', () => {
    const rs = linhas([
      tarefa({ id: 'legado', responsavel: 'Derylson' }),
      tarefa({ id: 'com', dono_id: 'p1' }),
      tarefa({ id: 'fechada', status: 'Concluída' }),
    ]);
    expect(rs.filter(r => noRecorteKpi(r, 'semDono')).map(r => r.task.id)).toEqual(['legado']);
  });

  it('sem prazo: aberta, sem prazo e não rotina', () => {
    const rs = linhas([
      tarefa({ id: 'sem' }),
      tarefa({ id: 'rotina', triagem: 'rotina' }),
      tarefa({ id: 'com', prazo: '2026-12-30' }),
    ]);
    expect(rs.filter(r => noRecorteKpi(r, 'semPrazo')).map(r => r.task.id)).toEqual(['sem']);
  });
});

describe('tiposDoRecorte', () => {
  it('junta grafias equivalentes na mais frequente e ordena em pt-BR', () => {
    const rs = linhas([
      tarefa({ id: '1', tipo: 'MELHORIA' }),
      tarefa({ id: '2', tipo: 'Melhoria' }),
      tarefa({ id: '3', tipo: 'Melhoria' }),
      tarefa({ id: '4', tipo: 'Análise' }),
      tarefa({ id: '5', tipo: 'Ajuste' }),
      tarefa({ id: '6', tipo: '  ' }),
    ]);
    expect(tiposDoRecorte(rs)).toEqual(['Ajuste', 'Análise', 'Melhoria']);
  });

  it('mesmoTipo casa sem acento e sem caixa', () => {
    expect(mesmoTipo('MELHORIA', 'Melhoria')).toBe(true);
    expect(mesmoTipo('Analise', 'Análise')).toBe(true);
    expect(mesmoTipo(null, 'Melhoria')).toBe(false);
  });
});

describe('comTipoEscolhido', () => {
  it('mantém o tipo que filtra mesmo sem linha na situação', () => {
    expect(comTipoEscolhido(['Bug'], 'Melhoria')).toEqual(['Bug', 'Melhoria']);
  });
  it('não duplica por grafia nem mexe em "Todos"', () => {
    expect(comTipoEscolhido(['Melhoria'], 'MELHORIA')).toEqual(['Melhoria']);
    expect(comTipoEscolhido(['Bug'], 'Todos')).toEqual(['Bug']);
  });
});
