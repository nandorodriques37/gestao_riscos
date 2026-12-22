// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { GrupoRecolhivel } from './GrupoRecolhivel';

afterEach(() => { cleanup(); });

const RISCO = ['risco', 'riscos'] as const;

it('a faixa recolhe pelo nome e diz quantos há, com a unidade escrita', () => {
  const onAlternar = vi.fn();
  const { rerender } = render(<GrupoRecolhivel titulo="Sem tratamento" n={12} unidade={RISCO} aberto onAlternar={onAlternar}><p>as linhas</p></GrupoRecolhivel>);
  const grupo = screen.getByRole('group', { name: 'Sem tratamento' });
  expect(grupo.querySelector('.faixa-grupo-contagem')!.textContent).toBe('12 riscos');
  const botao = screen.getByRole('button', { name: 'Sem tratamento', expanded: true });
  expect(document.getElementById(botao.getAttribute('aria-controls')!)!.textContent).toBe('as linhas');
  fireEvent.click(botao);
  expect(onAlternar).toHaveBeenCalledTimes(1);

  rerender(<GrupoRecolhivel titulo="Sem tratamento" n={1} unidade={RISCO} aberto={false} onAlternar={onAlternar}><p>as linhas</p></GrupoRecolhivel>);
  expect(screen.queryByText('as linhas')).toBeNull();
  // Recolhido não há o que controlar: apontar para um id que não existe é erro.
  expect(screen.getByRole('button', { name: 'Sem tratamento', expanded: false }).hasAttribute('aria-controls')).toBe(false);
  expect(grupo.querySelector('.faixa-grupo-contagem')!.textContent).toBe('1 risco');
});

it('sem `onAlternar` o nome é só título: o que a busca achou não se esconde', () => {
  render(<GrupoRecolhivel titulo="Mitigado" n={1} unidade={RISCO} aberto><p>as linhas</p></GrupoRecolhivel>);
  expect(screen.getByRole('heading', { level: 2, name: 'Mitigado' })).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('as linhas')).toBeTruthy();
});
