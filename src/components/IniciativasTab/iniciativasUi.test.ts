import { describe, expect, it } from 'vitest';
import type { Iniciativa, Kr, Marco, Objetivo, Pessoa } from '../../types';
import { OBJETIVO_BALDE } from '../../lib/portfolioUi';
import {
  agruparLinhas, comecePorAqui, linhasDasIniciativas, subtituloDaLista, type LinhaIniciativa,
} from './iniciativasUi';

const ini = (id: string, status: Iniciativa['status']) => ({ id, nome: id, status } as Iniciativa);
const semData = (id: string, iniciativa_id: string) => ({
  id, nome: id, iniciativa_id, status: 'previsto', data_plano_original: null, data_plano_atual: null, data_real: null,
} as Marco);

const sugerir = (iniciativas: Iniciativa[], marcos: Marco[]) => (
  comecePorAqui({ vencidas: [], iniciativas, marcos, atrasadas: [], semMarco: [], hoje: '2026-12-21' })
);

describe('comecePorAqui', () => {
  it('marco sem data: não conta nem aponta o de iniciativa encerrada', () => {
    const r = sugerir(
      [ini('pronta', 'concluida'), ini('desistida', 'cancelada'), ini('viva', 'em_execucao')],
      [semData('m1', 'pronta'), semData('m2', 'desistida'), semData('m3', 'viva')],
    );
    expect(r).toMatchObject({ kind: 'sem_data', n: 1, marco: { id: 'm3' }, iniciativa: { id: 'viva' } });
  });

  it('só iniciativa encerrada com marco sem data: nada a recomendar', () => {
    expect(sugerir([ini('pronta', 'concluida')], [semData('m1', 'pronta')])).toBeNull();
  });
});

/* ------------------------------------------------------------------ */

const HOJE = '2026-12-22';
const objetivos = [
  { id: 'o1', descricao: 'Reduzir ruptura' }, { id: 'o2', descricao: 'Implantar S&OP' }, { id: 'balde', descricao: OBJETIVO_BALDE },
] as Objetivo[];
const krs = [
  { id: 'k1', objetivo_id: 'o1', titulo: 'Ruptura' }, { id: 'k2', objetivo_id: 'o2', titulo: 'Ciclo' }, { id: 'k3', objetivo_id: 'o2', titulo: 'Acurácia' },
] as Kr[];
const pessoas = [{ id: 'ana', nome: 'Ana' }, { id: 'bia', nome: 'Bia' }] as Pessoa[];

function linhas(iniciativas: Partial<Iniciativa>[], marcos: Partial<Marco>[] = [], diasParada: [string, number][] = []): LinhaIniciativa[] {
  return linhasDasIniciativas({
    iniciativas: iniciativas.map((i, n) => ({
      id: `i${n + 1}`, nome: `Iniciativa ${n + 1}`, objetivo_id: 'o1', dono_id: 'ana', status: 'em_execucao', recurso: '',
      esforco: null, impacto2: null, gravidade: null, impacto_rs: null, inicio: null, kr_id: null,
      fim_plano_original: null, fim_plano_atual: null, ...i,
    }) as Iniciativa),
    objetivos, krs, pessoas,
    marcos: marcos.map((m, n) => ({
      id: `m${n + 1}`, nome: `Marco ${n + 1}`, iniciativa_id: 'i1', status: 'previsto',
      data_plano_original: null, data_plano_atual: null, data_real: null, ...m,
    }) as Marco),
    diasParada: new Map(diasParada), hoje: HOJE,
  });
}

describe('linhasDasIniciativas', () => {
  it('diz o KR do próprio objetivo com a posição dele; o de outro objetivo não conta', () => {
    const [move, solta, outro, semObjetivo] = linhas([
      { objetivo_id: 'o2', kr_id: 'k3' }, { objetivo_id: 'o2' }, { objetivo_id: 'o1', kr_id: 'k2' }, { objetivo_id: null },
    ]);
    expect(move.kr).toEqual({ n: 2, titulo: 'Acurácia' });
    expect([solta.kr, solta.temKr]).toEqual([null, true]);
    expect(outro.kr).toBeNull();
    expect([semObjetivo.objetivo, semObjetivo.temKr]).toEqual([null, false]);
  });

  it('no balde da migração é o mesmo que não ter objetivo', () => {
    expect(linhas([{ objetivo_id: 'balde' }])[0].objetivo).toBeNull();
  });

  it('a linha de apoio da situação: parada, início que passou ou início que vem', () => {
    const ls = linhas([
      { status: 'em_execucao', inicio: '2026-01-05' },
      { status: 'em_execucao', inicio: '2026-01-05' },
      { status: 'aprovada', inicio: '2026-10-01' },
      { status: 'aprovada', inicio: '2027-01-04' },
      { status: 'aprovada', inicio: HOJE },
      { status: 'aprovada' },
      { status: 'concluida', inicio: '2026-10-01' },
    ], [], [['i1', 93]]);
    expect(ls.map(l => l.apoio)).toEqual([
      'parada há 93 dias', null, 'início era 01/10', 'começa 04/01/27', 'começa hoje', null, null,
    ]);
  });

  it('só a aberta vence, pelo fim que vale hoje', () => {
    const ls = linhas([
      { fim_plano_original: '2026-11-01', fim_plano_atual: '2026-12-18' },
      { fim_plano_original: '2027-04-30' },
      { status: 'concluida', fim_plano_original: '2026-11-01' },
    ]);
    expect(ls.map(l => [l.fim, l.atraso])).toEqual([['2026-12-18', 4], ['2027-04-30', 0], ['2026-11-01', 0]]);
  });

  it('marcos na ordem do plano, sem os cancelados; o próximo é o pendente mais antigo', () => {
    const [l] = linhas([{}], [
      { nome: 'C', data_plano_original: '2026-12-01' },
      { nome: 'A', status: 'entregue', data_plano_original: '2026-08-01' },
      { nome: 'B', data_plano_original: '2026-09-01', data_plano_atual: '2026-10-01' },
      { nome: 'X', status: 'cancelado', data_plano_original: '2026-07-01' },
    ]);
    expect(l.marcos.map(m => m.nome)).toEqual(['A', 'B', 'C']);
    expect([l.entregues, l.proximo?.nome]).toEqual([1, 'B']);
  });

  it('marco sem data e falta de marco só cobram de quem ainda anda', () => {
    const cobra = (status: Iniciativa['status'], marcos: Partial<Marco>[]) => {
      const [l] = linhas([{ status }], marcos);
      return [l.semData?.nome, l.semMarco];
    };
    expect(cobra('em_execucao', [{ nome: 'Piloto' }])).toEqual(['Piloto', false]);
    expect(cobra('concluida', [{ nome: 'Piloto' }])).toEqual([undefined, false]);
    expect(cobra('aprovada', [])).toEqual([undefined, true]);
    expect(cobra('backlog', [])).toEqual([undefined, false]);
    expect(cobra('concluida', [])).toEqual([undefined, false]);
  });
});

describe('agruparLinhas', () => {
  const titulos = (ls: LinhaIniciativa[], por: Parameters<typeof agruparLinhas>[1]) => (
    agruparLinhas(ls, por, 'prioridade').map(g => `${g.titulo}: ${g.linhas.map(l => l.iniciativa.id).join(' ')}`)
  );

  it('o grupo mais cheio primeiro, e o "sem" sempre no fim e em alerta', () => {
    const ls = linhas([
      { objetivo_id: null, dono_id: null }, { objetivo_id: null, dono_id: null }, { objetivo_id: 'balde', dono_id: null },
      { objetivo_id: 'o1', dono_id: 'bia' }, { objetivo_id: 'o2' }, { objetivo_id: 'o2' },
    ]);
    expect(titulos(ls, 'objetivo')).toEqual([
      'Implantar S&OP: i5 i6', 'Reduzir ruptura: i4', 'Sem objetivo vinculado: i1 i2', 'Sem objetivo vinculado: i3',
    ]);
    expect(titulos(ls, 'dono')).toEqual(['Ana: i5 i6', 'Bia: i4', 'Sem dono: i1 i2 i3']);
    expect(agruparLinhas(ls, 'dono', 'prioridade').map(g => g.falta)).toEqual([false, false, true]);
  });

  it('por recurso, a grafia não separa e a média é das avaliadas', () => {
    const nota = (esforco: number, impacto2: number, gravidade: number) => ({ esforco, impacto2, gravidade });
    const grupos = agruparLinhas(linhas([
      { recurso: 'Supply', ...nota(2, 4, 4) }, { recurso: ' SUPPLY', ...nota(4, 4, 4) }, { recurso: 'supply' }, { recurso: ' ' },
    ]), 'recurso', 'prioridade');
    expect(grupos.map(g => [g.titulo, g.linhas.length, g.prioridadeMedia])).toEqual([
      ['Supply', 3, 5.5], ['Sem recurso definido', 1, null],
    ]);
  });

  it('soma o impacto em R$ de quem preencheu; sem nenhum, não há soma', () => {
    const [a] = agruparLinhas(linhas([{ impacto_rs: 1_000_000 }, { impacto_rs: null }, { impacto_rs: 400_000 }]), 'objetivo', 'nome');
    expect(a.impacto).toBe(1_400_000);
    expect(agruparLinhas(linhas([{}]), 'objetivo', 'nome')[0].impacto).toBeNull();
  });

  it('ordem: prioridade com quem custa menos no empate e a sem nota no fim; próximo marco; nome', () => {
    const ls = linhas([
      { nome: 'Delta', esforco: null },
      { nome: 'Cobre', esforco: 4, impacto2: 4, gravidade: 5 },
      { nome: 'Âmbar', esforco: 2, impacto2: 4, gravidade: 4 },
      { nome: 'Bronze', esforco: 1, impacto2: 4, gravidade: 4 },
    ], [
      { iniciativa_id: 'i1', data_plano_original: '2026-12-01' }, { iniciativa_id: 'i3', data_plano_original: '2026-11-01' },
    ]);
    const nomes = (ordem: Parameters<typeof agruparLinhas>[2]) => agruparLinhas(ls, 'objetivo', ordem)[0].linhas.map(l => l.iniciativa.nome);
    // Cobre e Âmbar valem 6; a Âmbar pede menos esforço.
    expect(nomes('prioridade')).toEqual(['Bronze', 'Âmbar', 'Cobre', 'Delta']);
    expect(nomes('prazo')).toEqual(['Âmbar', 'Delta', 'Bronze', 'Cobre']);
    expect(nomes('nome')).toEqual(['Âmbar', 'Bronze', 'Cobre', 'Delta']);
  });
});

describe('subtituloDaLista', () => {
  const marco = (status: Marco['status']) => ({ status } as Marco);
  const aprovada = (inicio: string) => ({ status: 'aprovada', inicio } as Iniciativa);

  it('execução, início vencido e marcos, cada um com o seu plural', () => {
    expect(subtituloDaLista(
      [ini('a', 'em_execucao'), ini('b', 'em_execucao'), aprovada('2026-10-01'), aprovada('2026-11-01'), aprovada('2027-01-04')],
      [marco('entregue'), marco('previsto'), marco('previsto'), marco('cancelado')], HOJE,
    )).toBe('2 em execução, 2 aprovadas com o início vencido, 1 de 3 marcos entregues.');
    expect(subtituloDaLista([aprovada('2026-10-01')], [marco('previsto')], HOJE))
      .toBe('Nenhuma em execução, 1 aprovada com o início vencido, 0 de 1 marco entregue.');
  });

  it('o que não existe não vira zero na frase', () => {
    expect(subtituloDaLista([ini('a', 'em_execucao')], [], HOJE)).toBe('1 em execução.');
  });
});
