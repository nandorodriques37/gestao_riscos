// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { Tab } from '../../types';
import { NavBottom } from './NavBottom';

afterEach(() => { cleanup(); });

function montar({ inicial = 'painel' as Tab, onAbrirPaleta = () => {} } = {}) {
  function App() {
    const [tab, setTab] = useState<Tab>(inicial);
    return (
      <NavBottom
        tab={tab} onChangeTab={setTab} mostrarTriagem={false} triagemPendente={0}
        autor="Ana" onPedirNome={() => {}} theme="light" onTheme={() => {}} onAbrirPaleta={onAbrirPaleta}
      />
    );
  }
  render(<App />);
}
const barra = () => screen.getByRole('navigation', { name: 'Seções' });
const mais = () => within(barra()).getByRole('button', { name: 'Mais' });

it('a barra leva às quatro telas de trabalho; o resto mora no Mais', async () => {
  montar();
  expect(within(barra()).getAllByRole('button').map(b => b.textContent)).toEqual(['Painel', 'Iniciativas', 'Riscos', 'Tarefas', 'Mais']);
  await userEvent.click(mais());
  const folha = within(screen.getByRole('dialog', { name: 'Todas as seções' }));
  await userEvent.click(folha.getByRole('button', { name: 'Plano' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  // Fora dos quatro, quem marca o lugar é o "Mais".
  expect(mais().dataset.ativo).toBe('true');
});

it('cada destino diz qual é, para o marcador levar a cor da camada', async () => {
  montar();
  await userEvent.click(within(barra()).getByRole('button', { name: 'Iniciativas' }));
  const atual = barra().querySelector<HTMLElement>("[aria-current='page']")!;
  expect(atual.dataset.destino).toBe('iniciativas');
});

it('"Buscar em tudo" abre a paleta, fecha a folha e deixa o foco no Mais', async () => {
  const onAbrirPaleta = vi.fn();
  montar({ onAbrirPaleta });
  await userEvent.click(mais());
  await userEvent.click(screen.getByRole('button', { name: 'Buscar em tudo' }));
  expect(onAbrirPaleta).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  // Quem devolve o foco ao fechar é a paleta, e ela devolve a quem o tinha.
  expect(document.activeElement).toBe(mais());
});
