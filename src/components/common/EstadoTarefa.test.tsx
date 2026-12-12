// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { EstadoTarefa, type EstadoDaTarefa } from './EstadoTarefa';

afterEach(() => { cleanup(); });

const CASOS: [EstadoDaTarefa, string][] = [
  ['a_fazer', 'A fazer'],
  ['em_andamento', 'Em andamento'],
  ['concluida', 'Concluída'],
  ['atrasada', 'Atrasada'],
];

it.each(CASOS)('%s escreve a palavra e marca o estado', (estado, palavra) => {
  const { container } = render(<EstadoTarefa estado={estado} />);
  expect(screen.getByText(palavra)).toBeTruthy();
  expect(container.querySelector(`[data-estado="${estado}"]`)).not.toBeNull();
});

it('o glifo é decorativo: a palavra é o nome acessível', () => {
  const { container } = render(<EstadoTarefa estado="atrasada" />);
  expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});

it('cada estado desenha uma forma diferente', () => {
  const formas = CASOS.map(([estado]) => {
    const { container, unmount } = render(<EstadoTarefa estado={estado} />);
    const f = container.querySelector('svg')!.innerHTML;
    unmount();
    return f;
  });
  expect(new Set(formas).size).toBe(4);
});

it('o rótulo sobrescreve a palavra', () => {
  render(<EstadoTarefa estado="atrasada" rotulo="Atrasada 12 dias" />);
  expect(screen.getByText('Atrasada 12 dias')).toBeTruthy();
});
