// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Composicao } from './Composicao';

afterEach(() => { cleanup(); });

const fatias = [
  { chave: 'ritmo', serie: 'conf_ritmo', label: 'No ritmo', valor: 0 },
  { chave: 'risco', serie: 'conf_risco', label: 'Em risco', valor: 2 },
  { chave: 'sem', serie: 'conf_sem', label: 'Sem leitura', valor: 5 },
];

it('a legenda mostra todas as séries, inclusive a que está em zero', () => {
  render(<Composicao fatias={fatias} vazio="Nada." />);
  expect(screen.getByText('No ritmo')).toBeTruthy();
  expect(document.querySelector('.lista-linhas')!.hasAttribute('data-compacta')).toBe(false);
});

it('compacta: a legenda cabe numa linha, só com o que está na barra', () => {
  render(<Composicao compacta fatias={fatias} vazio="Nada." />);
  expect(screen.queryByText('No ritmo')).toBeNull();
  const legenda = document.querySelector('.lista-linhas[data-compacta]')!;
  expect(legenda.textContent).toBe('Em risco2Sem leitura5');
});
