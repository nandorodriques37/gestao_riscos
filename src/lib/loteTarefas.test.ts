import { describe, expect, it } from 'vitest';
import { agoraNoLote, alternarNaSelecao, alternarVarias, resumoDoLote } from './loteTarefas';

const t = (id: string, dono_id: string | null, fila: 'agora' | 'proximo' | 'depois' = 'depois', status = '') =>
  ({ id, dono_id, fila, status });
const pessoas = [{ id: 'ana', nome: 'Ana Souza' }, { id: 'bia', nome: 'Bia Lima' }];

describe('alternarNaSelecao', () => {
  const ordem = ['a', 'b', 'c', 'd', 'e'];
  it('clique marca e desmarca uma', () => {
    const um = alternarNaSelecao(new Set(), 'b', ordem, null, false);
    expect([...um]).toEqual(['b']);
    expect([...alternarNaSelecao(um, 'b', ordem, 'b', false)]).toEqual([]);
  });
  it('Shift marca o intervalo desde a âncora, nos dois sentidos', () => {
    expect([...alternarNaSelecao(new Set(['b']), 'd', ordem, 'b', true)].sort()).toEqual(['b', 'c', 'd']);
    expect([...alternarNaSelecao(new Set(), 'a', ordem, 'c', true)].sort()).toEqual(['a', 'b', 'c']);
  });
  it('Shift sem âncora na tela vira clique simples', () => {
    expect([...alternarNaSelecao(new Set(), 'c', ordem, 'z', true)]).toEqual(['c']);
  });
});

describe('alternarVarias', () => {
  it('marca as que faltam; com todas marcadas, desmarca', () => {
    const s = alternarVarias(new Set(['a']), ['a', 'b']);
    expect([...s].sort()).toEqual(['a', 'b']);
    expect([...alternarVarias(s, ['a', 'b'])]).toEqual([]);
  });
});

describe('agoraNoLote', () => {
  it('soma o Agora de fora com as marcadas que chegam', () => {
    const todas = [t('x', 'ana', 'agora'), t('a', 'ana'), t('b', 'ana'), t('c', 'ana')];
    expect(agoraNoLote(todas, ['a', 'b'], { fila: 'agora' }, pessoas)).toBeNull();
    expect(agoraNoLote(todas, ['a', 'b', 'c'], { fila: 'agora' }, pessoas)).toBe('Agora de Ana ficaria com 4 de 3');
  });
  it('não conta duas vezes a marcada que já estava no Agora, nem as encerradas', () => {
    const todas = [t('x', 'ana', 'agora'), t('y', 'ana', 'agora', 'Concluída'), t('a', 'ana'), t('b', 'ana')];
    expect(agoraNoLote(todas, ['x', 'a', 'b'], { fila: 'agora' }, pessoas)).toBeNull();
  });
  it('passar para confere quem recebe; fora do Agora passa sempre', () => {
    const todas = [t('x', 'bia', 'agora'), t('y', 'bia', 'agora'), t('a', 'ana', 'agora'), t('b', 'ana', 'agora'), t('c', 'ana')];
    expect(agoraNoLote(todas, ['a', 'b'], { dono_id: 'bia' }, pessoas)).toBe('Agora de Bia ficaria com 4 de 3');
    expect(agoraNoLote(todas, ['c'], { dono_id: 'bia' }, pessoas)).toBeNull();
  });
  it('sem dono não vai ao Agora; tirar do Agora acima do limite passa', () => {
    expect(agoraNoLote([t('a', null), t('b', null)], ['a', 'b'], { fila: 'agora' }, pessoas)).toBe('2 marcadas sem dono');
    const cheio = ['1', '2', '3', '4', '5'].map(id => t(id, 'ana', 'agora'));
    expect(agoraNoLote(cheio, ['1', '2'], { fila: 'proximo' }, pessoas)).toBeNull();
  });
});

describe('resumoDoLote', () => {
  it('diz o que mudou, com plural', () => {
    expect(resumoDoLote({ fila: 'proximo' }, 3, pessoas)).toBe('3 tarefas movidas para Próximo');
    expect(resumoDoLote({ dono_id: 'bia' }, 1, pessoas)).toBe('1 tarefa passada para Bia Lima');
    expect(resumoDoLote({ prazo: '2026-12-27' }, 2, pessoas)).toBe('Prazo 27/12 em 2 tarefas');
    expect(resumoDoLote({ status: 'Concluída' }, 2, pessoas)).toBe('2 tarefas concluídas');
  });
});
