import { describe, it, expect } from 'vitest';
import { chaveDoTitulo, paginasRepetidas } from './notasRepetidas';

describe('chaveDoTitulo', () => {
  it('ignora caixa, acento, pontuação e traço de separação', () => {
    expect(chaveDoTitulo('Projeto Pysha')).toBe(chaveDoTitulo('Projeto - Pysha'));
    expect(chaveDoTitulo('Reunião: Comitê')).toBe(chaveDoTitulo('reuniao  comite!'));
    expect(chaveDoTitulo('  ---  ')).toBe('');
  });
});

describe('paginasRepetidas', () => {
  const p = (id: string, titulo: string) => ({ id, titulo });
  it('aponta cada página para a gêmea e ignora quem não tem', () => {
    const r = paginasRepetidas([p('a', 'Projeto Pysha'), p('b', 'Outra'), p('c', 'Projeto - Pysha')]);
    expect(r.get('a')?.id).toBe('c');
    expect(r.get('c')?.id).toBe('a');
    expect(r.has('b')).toBe(false);
  });
  it('títulos vazios não se repetem; em trio todos apontam para a primeira que não são eles', () => {
    expect(paginasRepetidas([p('a', ''), p('b', '   ')]).size).toBe(0);
    const r = paginasRepetidas([p('a', 'X'), p('b', 'x'), p('c', 'X.')]);
    expect(r.get('a')?.id).toBe('b');
    expect(r.get('b')?.id).toBe('a');
    expect(r.get('c')?.id).toBe('a');
  });
});

import { planoDeJuntar } from './notasRepetidas';

describe('planoDeJuntar', () => {
  it('nenhuma das duas na tela: a clicada em cima, a gêmea embaixo', () => {
    expect(planoDeJuntar({ cima: 'x', baixo: null }, 'a', 'b')).toEqual({ cima: 'a', baixo: 'b' });
  });
  it('uma delas já em cima: só a outra desce', () => {
    expect(planoDeJuntar({ cima: 'b', baixo: null }, 'a', 'b')).toEqual({ cima: null, baixo: 'a' });
    expect(planoDeJuntar({ cima: 'a', baixo: 'b' }, 'a', 'b')).toEqual({ cima: null, baixo: null });
  });
  it('uma delas já embaixo: a outra sobe, e a de baixo não troca de metade', () => {
    expect(planoDeJuntar({ cima: 'x', baixo: 'a' }, 'a', 'b')).toEqual({ cima: 'b', baixo: null });
  });
});
