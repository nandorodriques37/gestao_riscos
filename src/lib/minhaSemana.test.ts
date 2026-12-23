import { describe, expect, it } from 'vitest';
import type { EnrichedTaskRow } from './taskRows';
import type { Pessoa } from '../types';
import { apoioDaSemana, montarSemana, pessoasDaSemana, tituloDaSemana } from './minhaSemana';

type Linha = Omit<Partial<EnrichedTaskRow>, 'dono'> & { dono?: string | null; status?: string; aguarda?: string; prazo?: string | null; triagem?: string };

function linha(id: string, p: Linha): EnrichedTaskRow {
  return {
    idx: Number(id.replace(/\D/g, '')) || 0,
    task: {
      id, dono_id: p.dono === undefined ? 'eu' : p.dono, prazo: p.prazo === undefined ? '2099-01-01' : p.prazo,
      tarefa: id, quem_aguarda: p.aguarda ?? '', triagem: p.triagem ?? '',
    },
    normSt: p.status ?? 'A fazer',
    fila: p.fila ?? 'depois',
    atrasada: p.atrasada ?? false,
    sinais: p.sinais ?? [],
  } as unknown as EnrichedTaskRow;
}

const texto = (t: ReturnType<typeof tituloDaSemana>) => t.antes + t.alarme + t.depois;

describe('montarSemana', () => {
  it('Aguardam de você: abertas com quem aguarda que não caíram nas outras três', () => {
    const g = montarSemana([
      linha('t1', { aguarda: 'Graziela' }),
      linha('t2', { fila: 'agora', aguarda: 'V360' }),
      linha('t3', { aguarda: 'Lis', status: 'Concluída' }),
      linha('t4', { aguarda: '  ' }),
    ], 'eu');
    expect(g.map(x => [x.id, x.linhas.map(r => r.task.id)])).toEqual([['agora', ['t2']], ['aguardam', ['t1']], ['mais_adiante', ['t4']]]);
    expect(g[1].nome).toBe('Aguardam de você');
    expect(texto(tituloDaSemana(g))).toBe('2 tarefas na sua semana');
  });

  it('Sem prazo: as abertas sem data que não caíram em outra seção, fora da conta do título', () => {
    const g = montarSemana([
      linha('t1', { prazo: null }),
      linha('t2', { prazo: null, fila: 'agora' }),
      linha('t3', { prazo: null, aguarda: 'Lis' }),
      linha('t4', { prazo: null, triagem: 'rotina' }),
      linha('t5', { prazo: null, status: 'Concluída' }),
      linha('t6', { prazo: null, dono: 'outro' }),
    ], 'eu');
    expect(g.map(x => [x.id, x.linhas.map(r => r.task.id)])).toEqual([
      ['agora', ['t2']], ['aguardam', ['t3']], ['sem_prazo', ['t1']], ['mais_adiante', ['t4']],
    ]);
    expect(g[2].nome).toBe('Sem prazo');
    // Não é da semana: fica à vista, mas não infla o título.
    expect(texto(tituloDaSemana(g))).toBe('2 tarefas na sua semana');
    expect(texto(tituloDaSemana(montarSemana([linha('t1', { prazo: null })], 'eu')))).toBe('Sua semana está livre');
  });

  it('uma linha numa seção só: o Agora vence, atrasada não "vence em 7 dias"', () => {
    const g = montarSemana([
      linha('t1', { fila: 'agora', atrasada: true, sinais: ['atrasada'] }),
      linha('t2', { atrasada: true, sinais: ['atrasada'] }),
      linha('t3', { sinais: ['vence_7d'] }),
      linha('t4', {}),
      linha('t5', { dono: 'outro', fila: 'agora' }),
      linha('t6', { fila: 'agora', status: 'Concluída' }),
    ], 'eu');
    expect(g.map(x => [x.id, x.linhas.map(r => r.task.id)])).toEqual([
      ['agora', ['t1']], ['atrasadas', ['t2']], ['vence', ['t3']], ['mais_adiante', ['t4']],
    ]);
    expect(g[0].agora?.ocupadas).toBe(1);
  });

  it('o Agora aparece vazio; as outras seções, só com linha', () => {
    expect(montarSemana([], 'eu').map(x => x.id)).toEqual(['agora']);
    expect(texto(tituloDaSemana(montarSemana([], 'eu')))).toBe('Sua semana está livre');
  });

  it('o título conta a atrasada que está no Agora', () => {
    const g = montarSemana([linha('t1', { fila: 'agora', atrasada: true, sinais: ['atrasada'] })], 'eu');
    expect(tituloDaSemana(g)).toEqual({ antes: '1 tarefa na sua semana, ', alarme: 'já atrasada', depois: '' });
  });

  it('as seções somam as abertas da pessoa: nenhuma some', () => {
    const rows = [
      linha('t1', { fila: 'agora', prazo: null }), linha('t2', { atrasada: true }), linha('t3', { sinais: ['vence_7d'] }),
      linha('t4', { aguarda: 'Lis' }), linha('t5', { prazo: null }), linha('t6', {}),
      linha('t7', { prazo: null, triagem: 'rotina' }), linha('t8', { status: 'Concluída' }), linha('t9', { dono: 'outro' }),
    ];
    const g = montarSemana(rows, 'eu');
    expect(g.map(x => x.id)).toEqual(['agora', 'atrasadas', 'vence', 'aguardam', 'sem_prazo', 'mais_adiante']);
    expect(g.reduce((n, x) => n + x.linhas.length, 0)).toBe(7);
    expect(texto(tituloDaSemana(g))).toBe('4 tarefas na sua semana, 1 delas atrasada');
    expect(apoioDaSemana(g)).toBe('Fora dela: 1 sem prazo, 2 adiante.');
  });

  it('a semana de outra pessoa leva o nome dela, no título e em "Aguardam de"', () => {
    const g = montarSemana([
      linha('t1', { fila: 'agora', atrasada: true }), linha('t2', { atrasada: true }), linha('t3', { aguarda: 'Lis' }),
    ], 'eu', 'Bruno');
    expect(texto(tituloDaSemana(g, 'Bruno'))).toBe('Bruno: 3 na semana, 2 delas atrasadas');
    expect(g.at(-1)!.nome).toBe('Aguardam de Bruno');
    expect(texto(tituloDaSemana(g.slice(0, 2), 'Bruno'))).toBe('Bruno: 2 na semana, todas atrasadas');
    expect(texto(tituloDaSemana(montarSemana([], 'eu'), 'Bruno'))).toBe('A semana de Bruno está livre');
    expect(apoioDaSemana(montarSemana([], 'eu'))).toBe('Nenhuma tarefa aberta.');
  });
});

describe('pessoasDaSemana', () => {
  const PESSOAS = ['eu', 'ana', 'bia', 'caio', 'duda', 'edu'].map(id => ({ id, nome: id, ativo: id !== 'duda' })) as unknown as Pessoa[];
  const agora = (dono: string, n: number) => Array.from({ length: n }, (_, i) => linha(`${dono}${i}`, { dono, fila: 'agora' }));
  const rows = [
    ...agora('caio', 4), linha('b1', { dono: 'bia', atrasada: true }), linha('a1', { dono: 'ana', prazo: null }),
    linha('d1', { dono: 'duda' }), linha('x', { dono: null }), linha('e1', { dono: 'edu', status: 'Concluída' }),
  ];
  const ids = (xs: { id: string }[]) => xs.map(p => p.id);

  it('quem usa o app primeiro, depois de quem tem mais a decidir; quem não tem nada aberto fica fora', () => {
    const ps = pessoasDaSemana(rows, PESSOAS, 'eu');
    expect(ps.map(p => [p.id, p.situacao, p.alerta])).toEqual([
      ['eu', 'nada aberto', false], ['caio', '4 de 3 no Agora', true], ['bia', '1 atrasada', true],
      ['ana', '1 sem prazo', false], ['duda', 'em dia', false],
    ]);
  });

  it('no meio da rodada a ordem não muda: resolver alguém não faz a próxima ser pulada', () => {
    const ordem = ids(pessoasDaSemana(rows, PESSOAS, 'eu'));
    const depois = [...rows.filter(r => r.task.dono_id !== 'caio'), linha('e2', { dono: 'edu', atrasada: true })];
    expect(ids(pessoasDaSemana(depois, PESSOAS, 'eu', ordem))).toEqual(['eu', 'caio', 'bia', 'ana', 'duda', 'edu']);
    // Ficha excluída sai, mesmo estando na ordem.
    expect(ids(pessoasDaSemana(depois, PESSOAS.filter(p => p.id !== 'bia'), 'eu', ordem))).not.toContain('bia');
  });
});
