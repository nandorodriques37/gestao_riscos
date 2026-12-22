// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FaltamDados } from './FaltamDados';

afterEach(() => { cleanup(); });

it('lista só o que falta e escreve feitos/total', () => {
  render(<FaltamDados itens={[
    { rotulo: 'Dono do risco', feitos: 9, total: 44 },
    { rotulo: 'Resposta escolhida', feitos: 44, total: 44 },
  ]} />);
  expect(screen.getByText('Dono do risco')).toBeTruthy();
  expect(screen.getByText('9/44')).toBeTruthy();
  expect(screen.queryByText('Resposta escolhida')).toBeNull();
});

it('com tudo preenchido o painel inteiro some', () => {
  const { container } = render(<FaltamDados itens={[{ rotulo: 'A', feitos: 3, total: 3 }]} />);
  expect(container.firstChild).toBeNull();
});

it('a linha com onAbrir é botão e dispara; sem ele é só leitura', () => {
  const abrir = vi.fn();
  render(<FaltamDados itens={[
    { rotulo: 'Nota P × I', feitos: 1, total: 4, onAbrir: abrir },
    { rotulo: 'Exposição', feitos: 0, total: 4 },
  ]} />);
  fireEvent.click(screen.getByRole('button', { name: /Nota P × I/ }));
  expect(abrir).toHaveBeenCalledOnce();
  expect(screen.getAllByRole('button')).toHaveLength(1);
});

it('aceita título e apoio próprios', () => {
  render(<FaltamDados titulo="O que falta" apoio="Preencha para medir." itens={[{ rotulo: 'X', feitos: 0, total: 1 }]} />);
  expect(screen.getByRole('heading', { name: 'O que falta' })).toBeTruthy();
  expect(screen.getByText('Preencha para medir.')).toBeTruthy();
});

it('só promete que a linha leva a quem preenche quando alguma linha leva', () => {
  const { unmount } = render(<FaltamDados itens={[{ rotulo: 'Marco com data', feitos: 3, total: 90 }]} />);
  expect(screen.getByRole('complementary').textContent).not.toContain('leva a quem preenche');
  unmount();
  render(<FaltamDados itens={[{ rotulo: 'Marco com data', feitos: 3, total: 90, onAbrir: vi.fn() }]} />);
  expect(screen.getByRole('complementary').textContent).toContain('Cada linha leva a quem preenche.');
});

const DOIS = [{ rotulo: 'Data nos marcos', feitos: 86, total: 90 }, { rotulo: 'Valor de impacto', feitos: 0, total: 14 }];

it('em linha, no pé da tela: os campos lado a lado e, no celular, dobrados atrás de um botão', () => {
  render(<FaltamDados linha itens={DOIS} />);
  const painel = screen.getByRole('complementary', { name: 'Faltam dados' });
  expect(painel.hasAttribute('data-linha')).toBe(true);
  const dobra = screen.getByRole('button', { name: 'Faltam dados em 2 campos' });
  expect(dobra.getAttribute('aria-expanded')).toBe('false');
  expect(painel.hasAttribute('data-aberto')).toBe(false);
  fireEvent.click(dobra);
  expect(dobra.getAttribute('aria-expanded')).toBe('true');
  expect(painel.hasAttribute('data-aberto')).toBe(true);
});

it('o quadro lateral também dobra no celular, sem virar linha', () => {
  render(<FaltamDados dobraNoCelular itens={DOIS.slice(0, 1)} />);
  expect(screen.getByRole('complementary').hasAttribute('data-linha')).toBe(false);
  expect(screen.getByRole('button', { name: 'Faltam dados em 1 campo' })).toBeTruthy();
});
