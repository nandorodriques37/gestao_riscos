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
