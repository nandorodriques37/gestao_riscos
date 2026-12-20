import { describe, expect, it } from 'vitest';
import { dataDoAtalho } from './prazoAtalhos';

// Datas locais: o prazo é dia do calendário, não instante.
const dia = (a: number, m: number, d: number) => new Date(a, m - 1, d, 15, 30);

describe('dataDoAtalho', () => {
  it('Hoje é a data local de hoje', () => {
    expect(dataDoAtalho('hoje', dia(2026, 12, 16))).toBe('2026-12-16');
  });

  it('+7 dias atravessa mês e ano', () => {
    expect(dataDoAtalho('semana', dia(2026, 12, 28))).toBe('2027-01-04');
  });

  it('Sexta é a próxima sexta a partir de hoje', () => {
    // quarta 16/12/2026 → sexta 18
    expect(dataDoAtalho('sexta', dia(2026, 12, 16))).toBe('2026-12-18');
  });

  it('numa sexta, Sexta é o próprio dia', () => {
    expect(dataDoAtalho('sexta', dia(2026, 12, 18))).toBe('2026-12-18');
  });

  it('no sábado, Sexta é a da semana seguinte', () => {
    expect(dataDoAtalho('sexta', dia(2026, 12, 19))).toBe('2026-12-25');
  });
});
