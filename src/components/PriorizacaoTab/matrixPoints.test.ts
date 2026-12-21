import { describe, expect, it } from 'vitest';
import type { ActionableItem } from './actionable';
import { buildMatrixPoints, LARGURA_ROTULO_PCT, LIMITE_QUADRANTE, posicaoNoEixo, posicaoVertical, rotulosQueCabem } from './matrixPoints';

function item(rotulo: string, esforco: number, impacto2: number, gravidade: number, prioriz: number): ActionableItem {
  return {
    idx: 0, prioriz,
    item: { rotulo, contexto: '', recurso: '', status: 'Não iniciado', esforco, impacto2, gravidade },
  };
}

describe('buildMatrixPoints', () => {
  const ranked = [
    item('A', 1, 5, 3, 8),
    item('B', 3, 3, 2, 5),
    item('C', 1, 5, 5, 4),
    item('D', 1, 5, 1, 2),
  ];

  it('agrupa itens no mesmo (esforço, impacto) numa bolha com contagem', () => {
    const pts = buildMatrixPoints(ranked, null, null);
    expect(pts).toHaveLength(2);
    const grupo = pts.find(p => p.contagem === 3)!;
    expect(grupo.membros.map(m => m.rotulo)).toEqual(['A', 'C', 'D']);
    expect(grupo.num).toBe(1);
    expect(grupo.rotulo).toBe('A +2');
    // Tamanho pela maior gravidade do grupo.
    expect(grupo.size).toBeCloseTo(22 + 5 * 3.6);
  });

  it('não desloca o ponto: a posição é a do eixo, sem espalhar', () => {
    const [g] = buildMatrixPoints(ranked, null, null);
    expect(g.xPct).toBe(posicaoNoEixo(1));
    expect(g.yPct).toBe(100 - posicaoVertical(5));
  });

  it('o limite 2,5 cai no meio do gráfico, nos dois eixos', () => {
    expect(posicaoNoEixo(LIMITE_QUADRANTE)).toBe(50);
    expect(posicaoVertical(LIMITE_QUADRANTE)).toBe(50);
  });

  // "Grandes apostas" ficava atrás das bolhas de impacto 5 em toda largura.
  it('o alto do gráfico fica livre para o nome dos quadrantes', () => {
    expect(100 - posicaoVertical(5)).toBeGreaterThanOrEqual(14);
  });

  it('seleção de um membro seleciona a bolha e apaga as outras', () => {
    const pts = buildMatrixPoints(ranked, [2], null);
    const grupo = pts.find(p => p.contagem === 3)!;
    const solta = pts.find(p => p.contagem === 1)!;
    expect(grupo.isSelected).toBe(true);
    expect(grupo.dimmed).toBe(false);
    expect(solta.dimmed).toBe(true);
  });

  it('filtro de quadrante apaga o que está fora dele', () => {
    const pts = buildMatrixPoints(ranked, null, 'qw');
    expect(pts.find(p => p.contagem === 3)!.dimmed).toBe(false); // esforço 1, impacto 5
    expect(pts.find(p => p.contagem === 1)!.dimmed).toBe(true); // esforço 3, impacto 3
  });
});

describe('rotulosQueCabem', () => {
  it('só as seis primeiras levam nome e a que cai em cima de outra é suprimida', () => {
    const ranked = [
      item('A', 1, 5, 3, 9), item('B', 1.2, 5, 3, 8), item('C', 4, 1, 3, 7),
      item('D', 2, 2, 3, 6), item('E', 3, 4, 3, 5), item('F', 5, 5, 3, 4), item('G', 5, 3, 3, 3),
    ];
    const pts = buildMatrixPoints(ranked, null, null);
    const nomes = rotulosQueCabem(pts, null).map(p => p.rotulo);
    expect(nomes).not.toContain('G');
    expect(nomes).toContain('A');
    expect(nomes).not.toContain('B'); // colide com A
  });

  it('o hover traz o nome de quem estava fora das seis primeiras', () => {
    const ranked = Array.from({ length: 8 }, (_, i) => item(`I${i + 1}`, 1 + (i % 5), 1 + Math.floor(i / 2), 2, 9 - i));
    const pts = buildMatrixPoints(ranked, null, null);
    expect(rotulosQueCabem(pts, 7).map(p => p.rotulo)).toContain('I8');
  });

  // O nome da bolha de esforço 5 era puxado para dentro e caía em cima do da
  // bolha de esforço 4: a regra media os centros, não os retângulos.
  it('na borda o nome encosta no limite do gráfico e não cobre o do vizinho', () => {
    const pts = buildMatrixPoints([item('A', 4, 5, 5, 9), item('B', 5, 5, 5, 8)], null, null);
    const [a, b] = rotulosQueCabem(pts, null);
    expect([a.rotulo, b.rotulo]).toEqual(['A', 'B']);
    expect(b.rotuloXPct - a.rotuloXPct).toBeGreaterThanOrEqual(LARGURA_ROTULO_PCT);
    expect(b.rotuloXPct + LARGURA_ROTULO_PCT / 2).toBeLessThanOrEqual(100);
  });

  it('o nome sobe quando há outra bolha embaixo', () => {
    const pts = buildMatrixPoints([item('A', 1, 4, 4, 9), item('B', 1.5, 3.5, 3, 8)], null, null);
    const a = rotulosQueCabem(pts, null).find(p => p.rotulo === 'A')!;
    expect(a.acima).toBe(true);
    expect(a.rotuloXPct).toBe(posicaoNoEixo(1));
  });

  it('sem lugar livre em volta a bolha fica sem nome, e o mouse ainda o mostra', () => {
    const vizinhos = [2, 2.5, 3, 3.5, 4].flatMap(e => [2.5, 3.5].map(i => [e, i]));
    const pts = buildMatrixPoints(
      [item('Meio', 3, 3, 5, 9), ...vizinhos.map(([e, i], n) => item(`V${n}`, e, i, 5, 5))], null, null,
    );
    expect(rotulosQueCabem(pts, null).map(p => p.rotulo)).not.toContain('Meio');
    expect(rotulosQueCabem(pts, 0).map(p => p.rotulo)).toContain('Meio');
  });
});
