// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { SEM_DONO, type OpcaoDono } from '../../lib/agrupamentoDono';
import { FiltroPessoas } from './FiltroPessoas';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const OPCOES: OpcaoDono[] = [
  { id: 'p1', nome: 'Hugo Braga', semDono: false, abertas: 8 },
  { id: 'p2', nome: 'João Fernando', semDono: false, abertas: 9 },
  { id: SEM_DONO, nome: 'Sem dono', semDono: true, abertas: 49 },
];

/** Monta o filtro com estado de verdade e expõe a seleção atual. */
function montar(inicial: string[] = []) {
  let atual = inicial;
  function Casca() {
    const [sel, setSel] = useState(inicial);
    atual = sel;
    return <FiltroPessoas opcoes={OPCOES} selecionados={sel} onChange={setSel} />;
  }
  render(<Casca />);
  return { selecao: () => atual };
}

const gatilho = () => screen.getByRole('button', { name: /pessoas/i });
const abrir = () => fireEvent.click(gatilho());

it('é um campo com nome; sem recorte diz "Todas as pessoas" e mostra todas marcadas', () => {
  montar();
  expect(screen.getByRole('button', { name: 'Pessoas Todas as pessoas' })).toBe(gatilho());
  abrir();
  const caixas = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(caixas).toHaveLength(3);
  expect(caixas.every(c => c.checked)).toBe(true);
});

it('desmarcar uma vira "todas menos ela" e o botão conta o recorte', () => {
  const f = montar();
  abrir();
  fireEvent.click(screen.getByRole('checkbox', { name: /Sem dono/ }));
  expect(f.selecao()).toEqual(['p1', 'p2']);
  expect(gatilho().textContent).toContain('2 de 3');
});

it('"Todas" desfaz o recorte', () => {
  const f = montar(['p1']);
  abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
  expect(f.selecao()).toEqual([]);
});

it('a busca ignora acento e caixa', () => {
  montar();
  abrir();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar pessoa' }), { target: { value: 'joao' } });
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  expect(screen.getByText('João Fernando')).toBeTruthy();
});

it('Esc fecha o painel e devolve o foco ao botão', () => {
  montar();
  abrir();
  expect(screen.getByRole('dialog', { name: 'Filtrar por pessoa' })).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(gatilho());
});

it('clicar no NOME escolhe só aquela pessoa e fecha o painel; a caixa continua somando', () => {
  const f = montar();
  abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Só Hugo Braga' }));
  expect(f.selecao()).toEqual(['p1']);
  expect(screen.queryByRole('dialog')).toBeNull();
  abrir();
  fireEvent.click(screen.getByRole('checkbox', { name: 'João Fernando' }));
  expect(f.selecao()).toEqual(['p1', 'p2']);
});

it.each([
  ['cabe à direita do campo', 1440, 200, 'inicio'],
  ['não cabe à direita: abre para o outro lado', 1024, 800, 'fim'],
  // Ali o painel já encolhe; aberto para a esquerda, os nomes saíam da tela.
  ['tela estreita, campo na borda esquerda', 320, 25, 'inicio'],
])('o painel abre para o lado onde cabe: %s', (_, janela, esquerda, lado) => {
  vi.stubGlobal('innerWidth', janela);
  montar();
  gatilho().getBoundingClientRect = () => ({ left: esquerda }) as DOMRect;
  abrir();
  expect(screen.getByRole('dialog').dataset.alinhamento).toBe(lado);
});
