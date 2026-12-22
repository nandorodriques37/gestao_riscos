// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Insight } from './Insight';

afterEach(() => { cleanup(); });

it('a faixa termina no botão que resolve o que ela recomenda', async () => {
  const onClick = vi.fn();
  render(<Insight acao={{ rotulo: 'Abrir os 21', onClick }}>ligue <b>21 riscos</b> a uma iniciativa.</Insight>);
  const nota = screen.getByRole('note');
  // O espaço antes do botão é do texto: no celular ele vira link no fim da frase.
  expect(nota.textContent).toContain('Comece por aqui: ligue 21 riscos a uma iniciativa. Abrir os 21');
  await userEvent.click(within(nota).getByRole('button', { name: 'Abrir os 21' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('sem ação continua sendo só a frase', () => {
  render(<Insight>uma conclusão.</Insight>);
  expect(within(screen.getByRole('note')).queryByRole('button')).toBeNull();
});
