import { describe, expect, it } from 'vitest';
import { tempoParado } from './tempoParado';

const AGORA = new Date('2026-12-20T12:00:00Z');
const base = { rotina: false, aberta: true };

describe('tempoParado', () => {
  it('Agora a partir de 7 dias, Próximo a partir de 14; Depois nunca', () => {
    expect(tempoParado({ ...base, fila: 'agora', fila_desde: '2026-12-14T12:00:00Z' }, AGORA)).toBeNull();
    expect(tempoParado({ ...base, fila: 'agora', fila_desde: '2026-12-08T12:00:00Z' }, AGORA))
      .toEqual({ dias: 12, texto: 'há 12 dias no Agora' });
    expect(tempoParado({ ...base, fila: 'proximo', fila_desde: '2026-12-08T12:00:00Z' }, AGORA)).toBeNull();
    expect(tempoParado({ ...base, fila: 'proximo', fila_desde: '2026-11-20T12:00:00Z' }, AGORA)?.texto)
      .toBe('há 30 dias no Próximo');
    expect(tempoParado({ ...base, fila: 'depois', fila_desde: '2025-01-01T00:00:00Z' }, AGORA)).toBeNull();
  });

  it('encerrada, rotina ou sem data não contam', () => {
    const velho = '2026-01-01T00:00:00Z';
    expect(tempoParado({ fila: 'agora', fila_desde: velho, rotina: false, aberta: false }, AGORA)).toBeNull();
    expect(tempoParado({ fila: 'agora', fila_desde: velho, rotina: true, aberta: true }, AGORA)).toBeNull();
    expect(tempoParado({ ...base, fila: 'agora', fila_desde: null }, AGORA)).toBeNull();
  });
});
