// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoveMenu } from './MoveMenu';

afterEach(cleanup);

const DESTINOS = [{ id: 'agora', label: 'Agora' }, { id: 'proximo', label: 'Próximo' }, { id: 'depois', label: 'Depois' }];

function montar() {
  const naLinha = vi.fn();
  const mover = vi.fn();
  render(
    <div data-testid="linha" onClick={naLinha} onKeyDown={naLinha}>
      <MoveMenu options={DESTINOS} currentId="agora" onMove={mover} taskLabel="Plano" />
    </div>,
  );
  const botao = screen.getByRole('button', { name: 'Mover tarefa: Plano' });
  fireEvent.click(botao);
  return { naLinha, mover, botao, menu: screen.getByRole('menu', { name: 'Mover para' }) };
}

describe('menu de mover', () => {
  it('sai da linha para o corpo da página, e o que se faz nele não abre a linha', () => {
    const { naLinha, menu } = montar();
    // Dentro de uma lista com contêiner de medida, `fixed` mediria a lista, não a janela.
    expect(screen.getByTestId('linha').contains(menu)).toBe(false);
    fireEvent.pointerDown(within(menu).getByText('Mover para'));
    fireEvent.click(within(menu).getByText('Mover para'));
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(naLinha).not.toHaveBeenCalled();
  });

  it('pelo teclado: o foco entra no primeiro destino que vale, e as setas andam', () => {
    const { menu } = montar();
    const [, proximo, depois] = within(menu).getAllByRole('menuitem');
    expect(document.activeElement).toBe(proximo);
    fireEvent.keyDown(proximo, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(depois);
    fireEvent.keyDown(depois, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(proximo);
  });

  it('Esc e Tab fecham e devolvem o foco ao botão', () => {
    const { botao, menu } = montar();
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(botao);
    fireEvent.click(botao);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(botao);
  });

  it('apontar fora fecha; escolher move e fecha', () => {
    const { botao, mover } = montar();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(botao);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Depois' }));
    expect(mover).toHaveBeenCalledWith('depois');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
