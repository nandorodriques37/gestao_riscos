import { describe, it, expect } from 'vitest';
import type { Pessoa } from '../types';
import { pessoasSemTrabalho, trabalhoDaPessoa } from './pessoasCarga';

type T = Parameters<typeof trabalhoDaPessoa>[0][number];
const t = (o: Partial<T> = {}): T => ({
  status: 'A fazer', dono_id: 'p1', prazo: null, triagem: '', risco_id: null, fila: 'depois', ...o,
});
const pessoa = (id: string): Pessoa => ({
  id, nome: id, papel: '', area: '', dias_projeto_mes: null, ativo: true, version: 1, updated_at: '',
});

describe('trabalhoDaPessoa', () => {
  it('conta abertas, o Agora e as vagas; concluída e de outra pessoa não entram', () => {
    const r = trabalhoDaPessoa([
      t({ fila: 'agora' }), t({ fila: 'agora' }), t({ fila: 'proximo' }),
      t({ fila: 'agora', status: 'Concluída' }), t({ fila: 'agora', dono_id: 'p2' }), t({ dono_id: null, fila: 'agora' }),
    ], 'p1');
    expect(r).toEqual({ abertas: 3, agora: 2, vagas: 1, cheio: false });
  });
  it('três no Agora enche; pessoa sem tarefa tem as três vagas', () => {
    expect(trabalhoDaPessoa([t({ fila: 'agora' }), t({ fila: 'agora' }), t({ fila: 'agora' })], 'p1'))
      .toEqual({ abertas: 3, agora: 3, vagas: 0, cheio: true });
    expect(trabalhoDaPessoa([], 'p1')).toEqual({ abertas: 0, agora: 0, vagas: 3, cheio: false });
  });
});

describe('pessoasSemTrabalho', () => {
  it('só quem não tem iniciativa ativa, objetivo nem tarefa aberta', () => {
    const l = (id: string, i: number, o: number, ta: number) => ({ pessoa: pessoa(id), iniciativasAtivas: i, objetivos: o, tarefasAbertas: ta });
    expect(pessoasSemTrabalho([l('a', 0, 0, 0), l('b', 1, 0, 0), l('c', 0, 1, 0), l('d', 0, 0, 2)]).map(p => p.id)).toEqual(['a']);
  });
});
