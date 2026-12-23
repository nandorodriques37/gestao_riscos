import { describe, expect, it } from 'vitest';
import type { StoredRiskRecord } from '../../types';
import { linhasDeRisco, type LinhaRisco } from '../../lib/linhasDeRisco';
import { barrasPor, noClique, quemConcentra } from './analise';

let seq = 0;
const linhas = (...rs: Partial<StoredRiskRecord>[]): LinhaRisco[] => linhasDeRisco(
  rs.map(r => ({ id: `r${++seq}`, risco: `Risco ${seq}`, area: '', rotina: '', categoria: '', recurso: '', probab: null, impact: null, ...r }) as StoredRiskRecord),
  [], [], [], [],
);

describe('barrasPor', () => {
  it('conta riscos, não soma nota: quem não tem nota também aparece, na faixa dele', () => {
    const [cd] = barrasPor(linhas({ area: 'CD', probab: 5, impact: 5 }, { area: 'CD', probab: 1, impact: 2 }, { area: 'CD' }), 'area');
    expect(cd).toEqual({ valor: 'CD', nome: 'CD', total: 3, faixas: { critico: 1, alto: 0, medio: 0, baixo: 1, null: 1 } });
  });

  it('da maior para a menor, empate para quem tem mais críticos; o campo em branco vai para o fim', () => {
    const b = barrasPor(linhas(
      { recurso: 'B' }, { recurso: 'A' }, { recurso: 'C', probab: 5, impact: 5 }, { recurso: 'D' }, { recurso: 'D' },
      {}, { recurso: '  ' }, {},
    ), 'recurso');
    expect(b.map(x => [x.nome, x.total])).toEqual([['D', 2], ['C', 1], ['A', 1], ['B', 1], ['Sem recurso definido', 3]]);
  });
});

describe('noClique', () => {
  const [a, b] = linhas({ area: 'CD', probab: 5, impact: 4 }, {});
  it('acha quem está na barra, na célula e na faixa', () => {
    expect(noClique(a, { tipo: 'area', valor: 'CD' })).toBe(true);
    expect(noClique(a, { tipo: 'celula', probab: 5, impact: 4 })).toBe(true);
    expect(noClique(a, { tipo: 'celula', probab: 4, impact: 5 })).toBe(false);
    expect(noClique(a, { tipo: 'criticidade', valor: 'critico' })).toBe(true);
    expect(noClique(b, { tipo: 'criticidade', valor: 'critico' })).toBe(false);
  });
  it('a barra do campo em branco também tem nomes', () => {
    expect(noClique(b, { tipo: 'area', valor: '' })).toBe(true);
    expect(noClique(a, { tipo: 'area', valor: '' })).toBe(false);
  });
});

describe('quemConcentra', () => {
  const de = (ls: LinhaRisco[]) => quemConcentra([barrasPor(ls, 'area'), barrasPor(ls, 'categoria')], ls.length)?.nome;
  it('é a maior área; com uma só na tela, dizer que ela tem todos não informa: passa à divisão seguinte', () => {
    expect(de(linhas({ area: 'CD' }, { area: 'CD' }, { area: 'S&OP' }))).toBe('CD');
    expect(de(linhas({ area: 'CD', categoria: 'X' }, { area: 'CD', categoria: 'X' }, { area: 'CD', categoria: 'Y' }))).toBe('X');
  });
  it('campo em branco nunca concentra: é lacuna, não área', () => {
    expect(de(linhas({}, {}, { area: 'CD' }))).toBe('CD');
    expect(de(linhas({}, {}))).toBeUndefined();
  });
});
