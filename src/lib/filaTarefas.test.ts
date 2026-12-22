import { describe, it, expect } from 'vitest';
import {
  LIMITE_AGORA, acimaDoLimite, agruparPorFila, contagemNoAgora, ehFila, estaAberta, filaSugerida,
  pesoDeSinais, podeIrParaAgora, sinaisDaTarefa, vagasNoAgora, type Fila,
} from './filaTarefas';

const HOJE = '2026-12-12';
const nenhum = () => null;
type T = Parameters<typeof sinaisDaTarefa>[0];
const t = (o: Partial<T> = {}): T => ({
  status: 'A fazer', prazo: null, triagem: '', risco_id: null, dono_id: null, fila: 'depois', ...o,
});

describe('sinaisDaTarefa', () => {
  it('prazo vencido é atrasada', () => {
    expect(sinaisDaTarefa(t({ prazo: '2026-12-11' }), nenhum, HOJE)).toEqual(['atrasada']);
  });
  it('vence hoje e em 7 dias contam como "vence em 7d"; 8 dias não', () => {
    expect(sinaisDaTarefa(t({ prazo: '2026-12-12' }), nenhum, HOJE)).toEqual(['vence_7d']);
    expect(sinaisDaTarefa(t({ prazo: '2026-12-19' }), nenhum, HOJE)).toEqual(['vence_7d']);
    expect(sinaisDaTarefa(t({ prazo: '2026-12-20' }), nenhum, HOJE)).toEqual([]);
  });
  it('vira o ano sem errar a janela', () => {
    expect(sinaisDaTarefa(t({ prazo: '2027-01-02' }), nenhum, '2026-12-28')).toEqual(['vence_7d']);
  });
  it('rotina nunca atrasa nem vence', () => {
    expect(sinaisDaTarefa(t({ triagem: 'rotina', prazo: '2020-01-01' }), nenhum, HOJE)).toEqual([]);
  });
  it('concluída e cancelada não têm sinal', () => {
    expect(sinaisDaTarefa(t({ status: 'Concluída', prazo: '2020-01-01' }), nenhum, HOJE)).toEqual([]);
    expect(sinaisDaTarefa(t({ status: 'Cancelada', risco_id: 'r' }), () => 25, HOJE)).toEqual([]);
  });
  it('risco crítico é score acima de 14; 14 não é', () => {
    expect(sinaisDaTarefa(t({ risco_id: 'r' }), () => 15, HOJE)).toEqual(['risco_critico']);
    expect(sinaisDaTarefa(t({ risco_id: 'r' }), () => 14, HOJE)).toEqual([]);
    expect(sinaisDaTarefa(t({ risco_id: 'r' }), nenhum, HOJE)).toEqual([]);
  });
  it('soma sinais: atrasada e de risco crítico', () => {
    const s = sinaisDaTarefa(t({ risco_id: 'r', prazo: '2026-12-01' }), () => 25, HOJE);
    expect(s).toEqual(['atrasada', 'risco_critico']);
    expect(pesoDeSinais(s)).toBeGreaterThan(pesoDeSinais(['vence_7d']));
  });
});

describe('limite do Agora', () => {
  const agora = (n: number, dono = 'p1') =>
    Array.from({ length: n }, () => t({ dono_id: dono, fila: 'agora' }));

  it('conta só abertas da própria pessoa', () => {
    const lista = [...agora(2), t({ dono_id: 'p1', fila: 'agora', status: 'Concluída' }), ...agora(1, 'p2')];
    expect(contagemNoAgora(lista, 'p1')).toBe(2);
    expect(vagasNoAgora(lista, 'p1')).toBe(1);
  });
  it(`a quarta tarefa de ${LIMITE_AGORA} é recusada`, () => {
    expect(podeIrParaAgora(agora(3), 'p1')).toEqual({ ok: false, motivo: 'limite' });
    expect(podeIrParaAgora(agora(2), 'p1')).toEqual({ ok: true });
  });
  it('sem dono não entra no Agora', () => {
    expect(podeIrParaAgora([], null)).toEqual({ ok: false, motivo: 'sem_dono' });
  });
  it('a própria tarefa não ocupa vaga dela mesma', () => {
    const lista = agora(3);
    expect(podeIrParaAgora(lista, 'p1', lista[0])).toEqual({ ok: true });
  });
});

describe('acimaDoLimite', () => {
  const pessoas = [{ id: 'g', nome: 'Gabriel Souza' }, { id: 'h', nome: 'Hugo Braga' }, { id: 'l', nome: 'Hugo Lima' }];
  const noAgora = (dono_id: string, n: number, o: Partial<T> = {}) =>
    Array.from({ length: n }, () => t({ dono_id, fila: 'agora', ...o }));

  it('só quem passou das 3 vagas, do maior excesso ao menor, pelo nome curto', () => {
    const tarefas = [...noAgora('g', 4), ...noAgora('h', 9), ...noAgora('l', 3)];
    expect(acimaDoLimite(tarefas, pessoas)).toEqual([
      { id: 'h', nome: 'Hugo Braga', n: 9 },
      { id: 'g', nome: 'Gabriel', n: 4 },
    ]);
  });

  it('concluída não ocupa vaga', () => {
    expect(acimaDoLimite([...noAgora('g', 3), ...noAgora('g', 5, { status: 'Concluída' })], pessoas)).toEqual([]);
  });
});

describe('filas', () => {
  it('ehFila só aceita as três', () => {
    expect(['agora', 'proximo', 'depois'].every(ehFila)).toBe(true);
    expect(ehFila('urgente')).toBe(false);
  });
  it('sinal sugere Próximo, nunca Agora', () => {
    expect(filaSugerida(['atrasada'])).toBe('proximo');
    expect(filaSugerida([])).toBe('depois');
  });
  it('agrupa só abertas e manda fila desconhecida para Depois', () => {
    const g = agruparPorFila([
      t({ fila: 'agora' }), t({ fila: 'proximo' }), t({ fila: 'x' as Fila }),
      t({ fila: 'agora', status: 'Concluída' }),
    ]);
    expect([g.agora.length, g.proximo.length, g.depois.length]).toEqual([1, 1, 1]);
  });
  it('estaAberta', () => {
    expect(estaAberta({ status: '' })).toBe(true);
    expect(estaAberta({ status: 'Em andamento' })).toBe(true);
    expect(estaAberta({ status: 'Concluída' })).toBe(false);
  });
});
