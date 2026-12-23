import { describe, expect, it } from 'vitest';
import type { Iniciativa } from '../../types';
import { linhasDasIniciativas } from './iniciativasUi';
import { LARGURA_NOME_PCT, filaDePrioridade, lugarNoEixo, nomesQueCabem, pontosDaMatriz, subtituloDaMatriz, tituloDaMatriz } from './matriz';

const ini = (nome: string, esforco: number | null, impacto2: number | null, gravidade: number | null, status = 'aprovada') => (
  { id: nome, nome, esforco, impacto2, gravidade, status, recurso: '', fonte: 'risco' } as unknown as Iniciativa
);
const linhas = (...iniciativas: Iniciativa[]) => linhasDasIniciativas({
  iniciativas, objetivos: [], krs: [], pessoas: [], marcos: [], diasParada: new Map(), hoje: '2026-12-20',
});
const fila = (...iniciativas: Iniciativa[]) => filaDePrioridade(linhas(...iniciativas));
const nome = (x: { linha: { iniciativa: Iniciativa } }) => x.linha.iniciativa.nome;

describe('filaDePrioridade', () => {
  it('vai da maior nota para a menor; no empate, vem antes quem custa menos', () => {
    // Cara 5/4+5 = 6,25 · Barata 3,5/2+4,5 = 6,25 · Lenta 3/2+1 = 2,5
    const f = fila(ini('Cara', 4, 5, 5), ini('Lenta', 2, 3, 1), ini('Barata', 2, 3.5, 4.5));
    expect(f.map(x => [x.posicao, nome(x), x.nota])).toEqual([[1, 'Barata', 6.25], [2, 'Cara', 6.25], [3, 'Lenta', 2.5]]);
  });

  it('sem nota ou cancelada não entra; a concluída, sim', () => {
    const f = fila(ini('Sem esforço', null, 4, 4), ini('Cancelada', 1, 4, 4, 'cancelada'), ini('Pronta', 1, 4, 4, 'concluida'));
    expect(f.map(nome)).toEqual(['Pronta']);
  });

  it('2,5 ou mais é alto, nos dois eixos', () => {
    const f = fila(ini('a', 2.4, 2.5, 1), ini('b', 2.5, 2.5, 1), ini('c', 1, 2.4, 1), ini('d', 3, 1, 1));
    expect(Object.fromEntries(f.map(x => [nome(x), x.quadrante]))).toEqual({ a: 'qw', b: 'ga', c: 'bp', d: 'rv' });
  });
});

describe('pontosDaMatriz', () => {
  it('quem tem o mesmo esforço e impacto divide um ponto só, com a contagem', () => {
    const pts = pontosDaMatriz(fila(ini('A', 1, 5, 3), ini('B', 3, 3, 2), ini('C', 1, 5, 5), ini('D', 1, 5, 1)));
    expect(pts.map(p => p.itens.map(nome))).toEqual([['C', 'A', 'D'], ['B']]);
  });

  it('a posição é a da nota: o 1 e o 5 ficam a meia casa da borda, e o limite 2,5 a 40%', () => {
    expect([1, 2.5, 5].map(lugarNoEixo)).toEqual([10, 40, 90]);
    const [p] = pontosDaMatriz(fila(ini('A', 1, 5, 3)));
    expect([p.xPct, p.yPct]).toEqual([10, 10]);
  });

  it('a área cresce com a contagem: quatro no ponto, o dobro do diâmetro', () => {
    const [quatro, um] = pontosDaMatriz(fila(ini('A', 1, 5, 3), ini('B', 1, 5, 3), ini('C', 1, 5, 3), ini('D', 1, 5, 3), ini('E', 5, 1, 1)));
    expect(quatro.tamanho).toBe(2 * um.tamanho);
  });

  it('a descrição diz as notas com vírgula', () => {
    const [dois] = pontosDaMatriz(fila(ini('A', 2.5, 3.5, 4), ini('B', 2.5, 3.5, 4)));
    expect(dois.descricao).toBe('2 no mesmo ponto (esforço 2,5, impacto 3,5): A; B');
    const [sozinho] = pontosDaMatriz(fila(ini('C', 1, 3.25, 4)));
    expect(sozinho.descricao).toBe('C: prioridade 7,25');
  });
});

describe('nomesQueCabem', () => {
  // Um ponto por casa da escala: 86px entre colunas, 101px entre fileiras.
  const grade = pontosDaMatriz(fila(...[1, 2, 3, 4, 5].flatMap(i => [1, 2, 3].map(e => ini(`e${e}i${i}`, e, i, 3)))));
  const nomes = (r: ReturnType<typeof nomesQueCabem>) => r.map(n => nome(n.ponto.itens[0]));

  it('sem filtro, só os pontos das dez primeiras da fila; com filtro, todos os que ficaram', () => {
    expect(grade).toHaveLength(15);
    expect(nomes(nomesQueCabem(grade, null, null))).toEqual(grade.slice(0, 10).map(p => nome(p.itens[0])));
    const acesos = new Set(grade.slice(9, 14).map(p => p.chave));
    expect(nomes(nomesQueCabem(grade, null, acesos))).toEqual(grade.slice(9, 14).map(p => nome(p.itens[0])));
  });

  it('o ponto sob o mouse sempre diz o nome', () => {
    expect(nomes(nomesQueCabem(grade, grade[14].chave, null))).toContain(nome(grade[14].itens[0]));
  });

  // O nome da bolha de esforço 5 era puxado para dentro e caía em cima do da
  // bolha de esforço 4: a regra media os centros, não os retângulos.
  it('na borda, o nome não sai do gráfico nem cobre o do vizinho', () => {
    const [a, b] = nomesQueCabem(pontosDaMatriz(fila(ini('A', 4, 5, 5), ini('B', 5, 5, 5))), null, null);
    expect(nomes([a, b])).toEqual(['A', 'B']);
    expect(b.xPct - a.xPct).toBeGreaterThanOrEqual(LARGURA_NOME_PCT);
    expect(b.xPct + LARGURA_NOME_PCT / 2).toBeLessThanOrEqual(100);
  });

  it('o nome sobe quando há outro ponto embaixo', () => {
    const [a] = nomesQueCabem(pontosDaMatriz(fila(ini('A', 1, 4, 5), ini('B', 1.5, 3.5, 1))), null, null);
    expect(a).toMatchObject({ acima: true, xPct: lugarNoEixo(1) });
  });

  it('sem lugar em volta o ponto fica sem nome, e o mouse ainda o mostra', () => {
    const vizinhos = [2, 2.5, 3, 3.5, 4].flatMap(e => [2.5, 3.5].map(i => ini(`${e}/${i}`, e, i, 1)));
    const pts = pontosDaMatriz(fila(ini('Meio', 3, 3, 5), ...vizinhos));
    expect(nomes(nomesQueCabem(pts, null, null))).not.toContain('Meio');
    expect(nomes(nomesQueCabem(pts, pts[0].chave, null))).toContain('Meio');
  });

  it('o alto do gráfico é do nome dos quadrantes: sem lugar embaixo, o nome não sobe até lá', () => {
    const pts = pontosDaMatriz(fila(ini('Topo', 3, 5, 5), ...[2.5, 3, 3.5].map(e => ini(`v${e}`, e, 4.5, 1))));
    expect(nomes(nomesQueCabem(pts, null, null))).not.toContain('Topo');
  });
});

describe('o cabeçalho da Matriz', () => {
  it('o título conta os ganhos rápidos', () => {
    expect(tituloDaMatriz([])).toBe('Nenhuma iniciativa aberta foi avaliada');
    expect(tituloDaMatriz(fila(ini('a', 4, 4, 1)))).toBe('Nenhuma iniciativa aberta é ganho rápido');
    expect(tituloDaMatriz(fila(ini('a', 1, 4, 1), ini('b', 4, 4, 1)))).toBe('1 iniciativa aberta rende mais com menos esforço');
    expect(tituloDaMatriz(fila(ini('a', 1, 4, 1), ini('b', 2, 4, 1)))).toBe('2 iniciativas abertas rendem mais com menos esforço');
  });

  it('o subtítulo diz quantas entraram, e de quantas quando falta avaliar', () => {
    expect(subtituloDaMatriz(21, 21)).toBe('21 abertas e avaliadas. Quanto maior a nota, antes ela vem.');
    expect(subtituloDaMatriz(1, 1)).toBe('1 aberta e avaliada. Quanto maior a nota, antes ela vem.');
    expect(subtituloDaMatriz(19, 21)).toBe('19 de 21 abertas avaliadas. Quanto maior a nota, antes ela vem.');
    expect(subtituloDaMatriz(0, 3)).toBe('A nota sai de três campos da iniciativa: esforço, impacto e gravidade.');
  });
});
