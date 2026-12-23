// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ModalShell } from './ModalShell';

afterEach(cleanup);

function Cena({ campoPedeFoco }: { campoPedeFoco: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button onClick={() => setAberto(true)}>Abrir</button>
      {aberto && (
        <ModalShell titulo="Formulário" onClose={() => setAberto(false)}>
          <input aria-label="Nome" autoFocus={campoPedeFoco} />
        </ModalShell>
      )}
    </>
  );
}

it.each([true, false])('ao fechar, o foco volta a quem abriu (campo com autoFocus: %s)', campoPedeFoco => {
  render(<Cena campoPedeFoco={campoPedeFoco} />);
  const abrir = screen.getByRole('button', { name: 'Abrir' });
  abrir.focus();
  fireEvent.click(abrir);
  const dialogo = screen.getByRole('dialog', { name: 'Formulário' });
  expect(dialogo.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(abrir);
});
