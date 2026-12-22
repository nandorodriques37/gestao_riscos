// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Dobra } from './Dobra';

afterEach(() => { cleanup(); });

it('nasce recolhida: o nome e o resumo à vista, o conteúdo nem monta', () => {
  const Conteudo = vi.fn(() => <p>as mudanças</p>);
  render(<Dobra titulo="Atividade recente" resumo="as 20 últimas mudanças"><Conteudo /></Dobra>);
  expect(screen.getByRole('heading', { name: 'Atividade recente' })).toBeTruthy();
  expect(screen.getByText('as 20 últimas mudanças')).toBeTruthy();
  expect(Conteudo).not.toHaveBeenCalled();
});

it('o nome abre e fecha, e diz em que estado está', () => {
  render(<Dobra titulo="Origem e vetor" contagem={24}><p>a tabela</p></Dobra>);
  const botao = screen.getByRole('button', { name: 'Origem e vetor' });
  expect(botao.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getByText('24')).toBeTruthy();

  fireEvent.click(botao);
  expect(botao.getAttribute('aria-expanded')).toBe('true');
  expect(document.getElementById(botao.getAttribute('aria-controls')!)!.textContent).toBe('a tabela');

  fireEvent.click(botao);
  expect(screen.queryByText('a tabela')).toBeNull();
  // Recolhida não há o que controlar: apontar para um id que não existe é erro.
  expect(botao.hasAttribute('aria-controls')).toBe(false);
});
