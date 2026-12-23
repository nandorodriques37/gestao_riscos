import { describe, expect, it } from 'vitest';
import { rotuloVencimentos } from './filaRotulos';

describe('rotuloVencimentos', () => {
  it('até duas datas por extenso; com mais, só a conta', () => {
    expect(rotuloVencimentos([null, undefined])).toBeNull();
    expect(rotuloVencimentos([1, 1, null])).toBe('2 vencem amanhã');
    expect(rotuloVencimentos([2, 0])).toBe('1 vence hoje · 1 em 2 dias');
    expect(rotuloVencimentos([2, 0, 5])).toBe('3 vencem em 7 dias');
  });
});
