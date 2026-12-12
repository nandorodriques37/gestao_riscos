import { describe, it, expect } from 'vitest';
import { validarVinculo, ehTipoVinculo } from './vinculoNota';

const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('validarVinculo', () => {
  it('aceita sem ligação e ligação completa', () => {
    expect(validarVinculo('', null)).toBeNull();
    expect(validarVinculo(undefined, undefined)).toBeNull();
    expect(validarVinculo('objetivo', ID)).toBeNull();
  });
  it('recusa metade da ligação, tipo desconhecido e id fora de formato', () => {
    expect(validarVinculo('risco', '')).toMatch(/precisa/);
    expect(validarVinculo('', ID)).toMatch(/precisa/);
    expect(validarVinculo('pessoa', ID)).toMatch(/Tipo/);
    expect(validarVinculo('risco', 'abc')).toMatch(/Registro/);
  });
  it('reconhece os três tipos', () => {
    expect(['objetivo', 'iniciativa', 'risco'].every(ehTipoVinculo)).toBe(true);
    expect(ehTipoVinculo('tarefa')).toBe(false);
  });
});

import { alvoDoVinculo, alvosDoTipo, type AlvoVinculo } from './vinculoNota';

describe('alvos da ligação', () => {
  const alvos: AlvoVinculo[] = [
    { tipo: 'risco', id: ID, rotulo: 'Ruptura de frio' },
    { tipo: 'objetivo', id: 'b', rotulo: 'Zerar perdas' },
    { tipo: 'objetivo', id: 'a', rotulo: 'Ágil' },
  ];
  it('acha o alvo gravado; registro excluído ou sem ligação dá nulo', () => {
    expect(alvoDoVinculo('risco', ID, alvos)?.rotulo).toBe('Ruptura de frio');
    expect(alvoDoVinculo('objetivo', ID, alvos)).toBeNull();
    expect(alvoDoVinculo('', null, alvos)).toBeNull();
  });
  it('lista os de um tipo em ordem de nome', () => {
    expect(alvosDoTipo('objetivo', alvos).map(a => a.id)).toEqual(['a', 'b']);
  });
});
