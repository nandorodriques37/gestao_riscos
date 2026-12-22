import { describe, it, expect } from 'vitest';
import type { StoredTask } from '../types';
import { buildTaskRows } from './taskRows';
import { comTipoEscolhido, mesmoTipo, naPilula, naSituacao, comFalta, tiposDoRecorte, type PilulaTarefas } from './recorteTarefas';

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

describe('comFalta (mesma régua de saudeTrabalho)', () => {
  it('atrasada: aberta, com prazo vencido, nunca rotina', () => {
    const rs = linhas([
      tarefa({ id: 'v', prazo: '2026-12-01' }),
      tarefa({ id: 'r', prazo: '2026-12-01', triagem: 'rotina' }),
      tarefa({ id: 'c', prazo: '2026-12-01', status: 'Concluída' }),
      tarefa({ id: 'f', prazo: '2026-12-30' }),
    ]);
    expect(rs.filter(r => comFalta(r, 'atrasadas')).map(r => r.task.id)).toEqual(['v']);
  });

  it('sem dono: aberta e sem dono_id, mesmo com texto legado em responsavel', () => {
    const rs = linhas([
      tarefa({ id: 'legado', responsavel: 'Derylson' }),
      tarefa({ id: 'com', dono_id: 'p1' }),
      tarefa({ id: 'fechada', status: 'Concluída' }),
    ]);
    expect(rs.filter(r => comFalta(r, 'semDono')).map(r => r.task.id)).toEqual(['legado']);
  });

  it('sem prazo: aberta, sem prazo e não rotina', () => {
    const rs = linhas([
      tarefa({ id: 'sem' }),
      tarefa({ id: 'rotina', triagem: 'rotina' }),
      tarefa({ id: 'com', prazo: '2026-12-30' }),
    ]);
    expect(rs.filter(r => comFalta(r, 'semPrazo')).map(r => r.task.id)).toEqual(['sem']);
  });
});

describe('naPilula: uma pergunta por pílula, com as réguas de cima', () => {
  const rs = linhas([
    tarefa({ id: 'minha', dono_id: 'p1', prazo: '2026-12-30' }),
    tarefa({ id: 'minha-feita', dono_id: 'p1', status: 'Concluída' }),
    tarefa({ id: 'vencida', dono_id: 'p2', prazo: '2026-12-01' }),
    tarefa({ id: 'solta' }),
    tarefa({ id: 'cancelada', status: 'Cancelada' }),
  ]);
  const em = (p: PilulaTarefas, autorId: string | null = 'p1') => rs.filter(r => naPilula(r, p, autorId)).map(r => r.task.id);

  it('situação: abertas, encerradas e todas', () => {
    expect(em('abertas')).toEqual(['minha', 'vencida', 'solta']);
    expect(em('encerradas')).toEqual(['minha-feita', 'cancelada']);
    expect(em('todas')).toHaveLength(5);
  });

  it('o que falta: atrasadas, sem dono e sem prazo, só entre as abertas', () => {
    expect(em('atrasadas')).toEqual(['vencida']);
    expect(em('semDono')).toEqual(['solta']);
    expect(em('semPrazo')).toEqual(['solta']);
  });

  it('minhas: as abertas de quem usa o app; sem ficha, nenhuma', () => {
    expect(em('minhas')).toEqual(['minha']);
    expect(em('minhas', null)).toEqual([]);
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
