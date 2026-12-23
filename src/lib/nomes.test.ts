import { describe, expect, it } from 'vitest';
import { nomeCurto } from './nomes';

describe('nomeCurto', () => {
  const TIME = ['Hugo Braga', 'Hugo Lima', 'Gabriel Souza', 'Derylson'];

  it('o primeiro nome basta quando ninguém mais o tem', () => {
    expect(nomeCurto('Gabriel Souza', TIME)).toBe('Gabriel');
    expect(nomeCurto('Derylson', TIME)).toBe('Derylson');
  });

  it('repetido no time, leva o sobrenome junto, sem olhar acento nem caixa', () => {
    expect(nomeCurto('Hugo Braga', TIME)).toBe('Hugo Braga');
    expect(nomeCurto('João Fernando', ['João Fernando', 'JOAO Pedro'])).toBe('João Fernando');
  });

  it('sem sobrenome não há o que acrescentar', () => {
    expect(nomeCurto('Hugo', ['Hugo', 'Hugo Lima'])).toBe('Hugo');
  });
});
