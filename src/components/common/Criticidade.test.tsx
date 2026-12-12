// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Criticidade } from './Criticidade';

afterEach(() => { cleanup(); });

it('escreve a palavra da faixa e expõe o tier para o CSS', () => {
  const { container } = render(<Criticidade tier="critico" />);
  expect(screen.getByText('Crítico')).toBeTruthy();
  expect(container.querySelector('[data-tier="critico"]')).not.toBeNull();
});

it('mostra o valor junto da palavra só quando ele vem', () => {
  const { rerender } = render(<Criticidade tier="alto" valor={12} />);
  expect(screen.getByText('12')).toBeTruthy();
  expect(screen.getByText('Alto')).toBeTruthy();
  rerender(<Criticidade tier="alto" />);
  expect(screen.queryByText('12')).toBeNull();
});

it('aceita valor zero como valor', () => {
  render(<Criticidade tier="baixo" valor={0} />);
  expect(screen.getByText('0')).toBeTruthy();
});
