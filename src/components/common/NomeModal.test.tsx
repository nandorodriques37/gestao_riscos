// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NomeModal } from './NomeModal';

afterEach(cleanup);

function montar(nome = '') {
  const onSalvar = vi.fn();
  const onClose = vi.fn();
  render(<NomeModal nome={nome} onSalvar={onSalvar} onClose={onClose} />);
  return { onSalvar, onClose, campo: screen.getByRole('textbox', { name: 'Seu nome' }) as HTMLInputElement };
}

it('abre no campo, com o nome de hoje, e diz que não é login', () => {
  const { campo } = montar('Ana');
  expect(document.activeElement).toBe(campo);
  expect(campo.value).toBe('Ana');
  expect(screen.getByRole('dialog', { name: 'Quem é você?' }).textContent).toContain('Não é login');
});

it('Enter salva o nome sem espaços sobrando', () => {
  const { campo, onSalvar } = montar();
  fireEvent.change(campo, { target: { value: '  Ana Souza ' } });
  fireEvent.submit(campo.closest('form')!);
  expect(onSalvar).toHaveBeenCalledWith('Ana Souza');
});

it('"Agora não" e Esc fecham sem gravar', () => {
  const { campo, onSalvar, onClose } = montar('Ana');
  fireEvent.change(campo, { target: { value: 'Outra' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
  fireEvent.keyDown(campo, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(2);
  expect(onSalvar).not.toHaveBeenCalled();
});

it('apagar o nome é permitido e avisa o que acontece', () => {
  const { campo, onSalvar } = montar('Ana');
  fireEvent.change(campo, { target: { value: '' } });
  expect(screen.getByRole('dialog').textContent).toContain('não identificado');
  fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
  expect(onSalvar).toHaveBeenCalledWith('');
});
