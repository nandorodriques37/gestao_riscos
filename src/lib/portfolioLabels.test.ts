import { describe, expect, it } from 'vitest';
import { formatarNota } from './portfolioLabels';

describe('formatarNota', () => {
  it('escreve a nota com vírgula e só com as casas que ela tem', () => {
    expect(formatarNota(4)).toBe('4');
    expect(formatarNota(2.5)).toBe('2,5');
    expect(formatarNota(7.25)).toBe('7,25');
    expect(formatarNota(3.333)).toBe('3,33');
    expect(formatarNota(3.999)).toBe('4');
  });
  it('sem nota, travessão', () => {
    expect(formatarNota(null)).toBe('—');
    expect(formatarNota(undefined)).toBe('—');
  });
});
