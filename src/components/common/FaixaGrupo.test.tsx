// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { FaixaGrupo } from './FaixaGrupo';

afterEach(() => { cleanup(); });

it('escreve título e contagem e usa o petróleo por padrão', () => {
  const { container } = render(<FaixaGrupo titulo="Sem tratamento" contagem={44} />);
  expect(screen.getByText('Sem tratamento')).toBeTruthy();
  expect(screen.getByText('44')).toBeTruthy();
  const faixa = container.querySelector('.faixa-grupo') as HTMLElement;
  expect(faixa.dataset.cor).toBe('petroleo');
  expect(faixa.style.getPropertyValue('--faixa-cor')).toBe('var(--brand-core)');
});

it('traduz a cor do estado em token, nunca em hex', () => {
  const { container } = render(<FaixaGrupo titulo="Atrasadas" cor="alerta" />);
  const faixa = container.querySelector('.faixa-grupo') as HTMLElement;
  expect(faixa.style.getPropertyValue('--faixa-cor')).toBe('var(--alerta)');
});

it('vira título de região quando recebe o nível e mostra o lado direito', () => {
  render(<FaixaGrupo titulo="Objetivo" como="h3" direita={<button type="button">Recolher</button>} />);
  expect(screen.getByRole('heading', { level: 3, name: 'Objetivo' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Recolher' })).toBeTruthy();
});

it('sem contagem não desenha a pílula', () => {
  const { container } = render(<FaixaGrupo titulo="Só o nome" />);
  expect(container.querySelector('.faixa-grupo-contagem')).toBeNull();
});
