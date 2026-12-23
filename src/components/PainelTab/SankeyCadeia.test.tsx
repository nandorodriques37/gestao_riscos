// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FluxoDaCadeia } from '../../lib/portfolioMetrics';
import { SankeyCadeia } from './SankeyCadeia';

afterEach(cleanup);

const fluxo: FluxoDaCadeia = {
  nos: [
    { camada: 'objetivo', total: 6 }, { camada: 'iniciativa', total: 24 },
    { camada: 'risco', total: 46 }, { camada: 'trabalho', total: 233 },
  ],
  elos: [
    { de: 'objetivo', para: 'iniciativa', ligados: 24, soltosDe: [{ n: 2, chave: 'objetivo_sem_iniciativa' }], soltosPara: [] },
    { de: 'iniciativa', para: 'risco', ligados: 13, soltosDe: [{ n: 8, chave: null }], soltosPara: [{ n: 21, chave: 'risco_sem_objetivo' }] },
    { de: 'risco', para: 'trabalho', ligados: 35, soltosDe: [{ n: 12, chave: 'risco_sem_tratamento' }], soltosPara: [{ n: 184, chave: null }] },
  ],
} as FluxoDaCadeia;

const montar = (f = fluxo) => render(<SankeyCadeia fluxo={f} onIrPara={vi.fn()} onAbrirLacuna={vi.fn()} />);

/** O pior caso do desenho: colunas baixas, em que tudo disputa a mesma faixa de altura. */
const apertado: FluxoDaCadeia = {
  nos: [
    { camada: 'objetivo', total: 3 }, { camada: 'iniciativa', total: 3 },
    { camada: 'risco', total: 4 }, { camada: 'trabalho', total: 400 },
  ],
  elos: [
    { de: 'objetivo', para: 'iniciativa', ligados: 2, soltosDe: [{ n: 1, chave: 'objetivo_sem_iniciativa' }], soltosPara: [{ n: 1, chave: 'iniciativa_sem_objetivo' }] },
    { de: 'iniciativa', para: 'risco', ligados: 1, soltosDe: [{ n: 2, chave: null }], soltosPara: [{ n: 2, chave: 'risco_sem_objetivo' }] },
    { de: 'risco', para: 'trabalho', ligados: 3, soltosDe: [{ n: 1, chave: 'risco_sem_tratamento' }], soltosPara: [{ n: 397, chave: null }] },
  ],
} as FluxoDaCadeia;

/** Caixa de um texto na maior letra que o desenho usa: 20 de corpo, ~10 por caractere. */
function caixa(t: Element) {
  const x = Number(t.getAttribute('x'));
  const y = Number(t.getAttribute('y'));
  const larg = (t.textContent ?? '').length * 10;
  const ancora = t.getAttribute('text-anchor');
  const de = ancora === 'end' ? x - larg : ancora === 'middle' ? x - larg / 2 : x;
  return { texto: t.textContent, de, ate: de + larg, cima: y - 16, baixo: y + 5 };
}

it('o rótulo da ponta solta fica depois do toco, nunca em cima da borda dele', () => {
  montar();
  const pontas = [...document.querySelectorAll('.sankey-solto')];
  expect(pontas).toHaveLength(5);
  for (const g of pontas) {
    const xs = [...g.querySelector('path')!.getAttribute('d')!.matchAll(/[ML] ([\d.]+) /g)].map(m => Number(m[1]));
    const texto = g.querySelector('text')!;
    const x = Number(texto.getAttribute('x'));
    if (texto.getAttribute('text-anchor') === 'start') expect(x).toBeGreaterThan(Math.max(...xs));
    else expect(x).toBeLessThan(Math.min(...xs));
  }
});

it('o título e a legenda vêm antes do desenho, numa linha só', () => {
  montar();
  const topo = screen.getByRole('heading', { name: 'A cadeia, de ponta a ponta' }).parentElement!;
  expect(topo.querySelector('.sankey-legenda')).toBeTruthy();
  expect(topo.compareDocumentPosition(document.querySelector('svg')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('o risco solto leva o nome da lacuna que o conta: sem objetivo', () => {
  montar();
  expect(screen.getByRole('button', { name: '21 riscos sem objetivo — abrir' })).toBeTruthy();
});

it.each([['dados de produção', fluxo], ['colunas baixas', apertado]] as const)(
  'nenhum texto do mesmo vão cai em cima de outro (%s)', (_nome, f) => {
    montar(f);
    const vaos = [...document.querySelectorAll('.sankey > g:not(.sankey-no)')];
    expect(vaos).toHaveLength(3);
    for (const vao of vaos) {
      const caixas = [...vao.querySelectorAll('text')].map(caixa);
      caixas.forEach((a, i) => caixas.slice(i + 1).forEach(b => {
        const encosta = a.de < b.ate && b.de < a.ate && a.cima < b.baixo && b.cima < a.baixo;
        expect(encosta, `"${a.texto}" sobre "${b.texto}"`).toBe(false);
      }));
    }
  },
);

it('o rótulo de um lado não entra no toco do outro', () => {
  montar();
  const riscoTrabalho = [...document.querySelectorAll('.sankey > g:not(.sankey-no)')][2];
  const [semTratamento, livres] = [...riscoTrabalho.querySelectorAll('.sankey-solto')];
  const pontaDoToco = Math.min(...[...livres.querySelector('path')!.getAttribute('d')!.matchAll(/[ML] ([\d.]+) /g)].map(m => Number(m[1])));
  expect(caixa(semTratamento.querySelector('text')!).ate).toBeLessThanOrEqual(pontaDoToco);
});

it('o nome da coluna não encosta no total dela, nem sai por cima do desenho', () => {
  montar();
  // Na maior letra: 20 de corpo no nome (a cedilha desce ~5) e 28 na cifra (~20 de altura).
  for (const no of document.querySelectorAll('.sankey-no')) {
    const nome = Number(no.querySelector('.sankey-rotulo')!.getAttribute('y'));
    const total = Number(no.querySelector('.sankey-total')!.getAttribute('y'));
    const coluna = Number(no.querySelector('rect')!.getAttribute('y'));
    expect(nome - 15).toBeGreaterThanOrEqual(0);
    expect(total - 20).toBeGreaterThan(nome + 5);
    expect(total).toBeLessThan(coluna);
  }
});
