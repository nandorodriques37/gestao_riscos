import { describe, it, expect } from 'vitest';
import type { Iniciativa, Objetivo, Pessoa, StoredTask } from '../types';
import { linhasDePessoas, pessoasSemTrabalho } from './pessoasCarga';

const HOJE = '2026-12-10';
let seq = 0;
const pessoa = (id: string, teto: number | null = null): Pessoa => ({
  id, nome: id, papel: '', area: '', dias_projeto_mes: teto, ativo: true, version: 1, updated_at: '',
});
const iniciativa = (dono_id: string, o: Partial<Iniciativa> = {}) => ({
  id: `i${++seq}`, dono_id, status: 'aprovada', esforco_dias: null, inicio: null, fim_plano_original: null, fim_plano_atual: null, ...o,
}) as Iniciativa;
/** Iniciativa com esforço e janela dentro do mês de HOJE. */
const noMes = (dono_id: string, dias: number, o: Partial<Iniciativa> = {}) => (
  iniciativa(dono_id, { esforco_dias: dias, inicio: '2026-12-01', fim_plano_atual: '2026-12-20', ...o })
);
const tarefa = (dono_id: string | null, o: Partial<StoredTask> = {}) => ({
  id: `t${++seq}`, status: 'A fazer', dono_id, fila: 'depois', prazo: null, triagem: '', risco_id: null, ...o,
}) as StoredTask;

const linhas = (pessoas: Pessoa[], iniciativas: Iniciativa[] = [], tarefas: StoredTask[] = [], objetivos: Objetivo[] = []) => (
  linhasDePessoas({ pessoas, objetivos, iniciativas, tarefas, hoje: HOJE })
);
const semCarga = (...iniciativas: Iniciativa[]) => linhas([pessoa('ana')], iniciativas)[0].semCarga;

describe('linhasDePessoas', () => {
  it('a ordem é a da carga: dias do mês, iniciativas, tarefas abertas e, no empate, o nome', () => {
    const time = ['eva', 'abel', 'ana', 'bia', 'caio', 'davi'].map(id => pessoa(id));
    const ordem = linhas(
      time,
      [iniciativa('bia'), noMes('caio', 5), noMes('davi', 20)],
      [tarefa('ana'), tarefa('ana')],
    ).map(l => l.pessoa.id);
    expect(ordem).toEqual(['davi', 'caio', 'bia', 'ana', 'abel', 'eva']);
  });

  it('conta só o que está ativo e é da pessoa', () => {
    const [ana] = linhas(
      [pessoa('ana')],
      [
        iniciativa('ana'), iniciativa('ana', { status: 'pausada' }), iniciativa('ana', { status: 'em_execucao' }),
        iniciativa('ana', { status: 'concluida' }), iniciativa('ana', { status: 'backlog' }), iniciativa('bia'),
      ],
      [
        tarefa('ana', { fila: 'agora' }), tarefa('ana', { fila: 'agora' }), tarefa('ana'),
        tarefa('ana', { fila: 'agora', status: 'Concluída' }), tarefa('bia', { fila: 'agora' }), tarefa(null, { fila: 'agora' }),
      ],
      [{ id: 'o1', dono_id: 'ana' }, { id: 'o2', dono_id: 'bia' }] as Objetivo[],
    );
    expect(ana).toMatchObject({ iniciativas: 3, emExecucao: 1, acimaDoLimite: false, tarefas: 3, agora: 2, objetivos: 1 });
  });

  it('mais de duas em execução ao mesmo tempo passa do limite', () => {
    const emCurso = (n: number) => linhas([pessoa('ana')], Array.from({ length: n }, () => iniciativa('ana', { status: 'em_execucao' })))[0];
    expect(emCurso(2).acimaDoLimite).toBe(false);
    expect(emCurso(3)).toMatchObject({ emExecucao: 3, acimaDoLimite: true });
  });

  it('a carga é a fatia do mês, contra o teto de cada um', () => {
    const [ana, bia, caio] = linhas(
      [pessoa('ana', 20), pessoa('bia', 40), pessoa('caio')],
      [noMes('ana', 10, { fim_plano_atual: '2027-01-20' }), noMes('ana', 30), noMes('bia', 30), noMes('caio', 8)],
    );
    expect(ana).toMatchObject({ dias: 35, teto: 20, acimaDoTeto: true, semCarga: null });
    expect(bia).toMatchObject({ dias: 30, teto: 40, acimaDoTeto: false });
    expect(caio).toMatchObject({ dias: 8, teto: null, acimaDoTeto: false });
  });

  it('com iniciativa e sem carga no mês, diz por quê', () => {
    expect(semCarga(iniciativa('ana'))).toBe('falta esforço ou data na iniciativa');
    // Sem fim, a janela vale só o mês em que começou.
    expect(semCarga(noMes('ana', 5, { inicio: '2026-09-01', fim_plano_atual: null }))).toBe('falta esforço ou data na iniciativa');
    // A que falta preencher vem antes da vencida: é o que dá para resolver.
    expect(semCarga(iniciativa('ana'), iniciativa('ana'), noMes('ana', 5, { inicio: '2026-09-01', fim_plano_atual: '2026-10-30' })))
      .toBe('falta esforço ou data em 2 iniciativas');
    expect(semCarga(noMes('ana', 5, { inicio: '2026-09-01', fim_plano_atual: '2026-10-30' }))).toBe('1 iniciativa vencida, fora da conta');
    expect(semCarga(
      noMes('ana', 5, { inicio: '2026-09-01', fim_plano_atual: '2026-10-30' }),
      noMes('ana', 5, { inicio: '2026-08-01', fim_plano_atual: null, fim_plano_original: '2026-09-30' }),
    )).toBe('2 iniciativas vencidas, fora da conta');
    expect(semCarga(noMes('ana', 5, { inicio: '2027-02-01', fim_plano_atual: '2027-03-30' }))).toBe('nada previsto para este mês');
  });

  it('carga medida ou nenhuma iniciativa ativa não pede explicação', () => {
    expect(semCarga(noMes('ana', 5), iniciativa('ana'))).toBeNull();
    expect(semCarga(iniciativa('ana', { status: 'concluida' }))).toBeNull();
  });
});

describe('pessoasSemTrabalho', () => {
  it('só quem não tem iniciativa ativa, objetivo nem tarefa aberta', () => {
    const todas = linhas(
      ['a', 'b', 'c', 'd'].map(id => pessoa(id)),
      [iniciativa('b'), iniciativa('a', { status: 'concluida' })],
      [tarefa('d'), tarefa('a', { status: 'Cancelada' })],
      [{ id: 'o1', dono_id: 'c' }] as Objetivo[],
    );
    expect(pessoasSemTrabalho(todas).map(l => l.pessoa.id)).toEqual(['a']);
  });
});
