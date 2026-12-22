// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AcaoRisco } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { TriagemTab } from './TriagemTab';

afterEach(cleanup);

const acao = (id: string, triagem = '') => ({
  id, risco_id: null, descricao: `Ação ${id}`, resultado_esperado: '', status: 'aberta',
  triagem, dono_id: null, iniciativa_id: null, prazo: null, indicador_sucesso: '', version: 1,
}) as unknown as AcaoRisco;

function montar(acoes: AcaoRisco[]) {
  const pf = {
    portfolio: { pessoas: [], objetivos: [], krs: [], medicoes: [], iniciativas: [], marcos: [], acoes_risco: acoes },
    loading: false, error: null, clearError: vi.fn(), patchEntidade: vi.fn(), patchVarios: vi.fn(),
    promoverTriagem: vi.fn(), migrarAcoes: vi.fn(),
  } as unknown as UsePortfolio;
  render(<TriagemTab pf={pf} records={[]} />);
}

const cabecalho = () => ({
  grupo: document.querySelector('.page-kicker')!.textContent,
  titulo: screen.getByRole('heading', { level: 1 }).textContent,
  subtitulo: document.querySelector<HTMLElement>('.page-subtitle')!,
});

it('o cabeçalho é o das outras abas, e o subtítulo fica no celular: ele explica a própria aba', () => {
  montar([acao('a'), acao('b')]);
  const { grupo, titulo, subtitulo } = cabecalho();
  expect(grupo).toBe('Triagem');
  expect(titulo).toBe('2 itens do plano antigo esperam destino');
  expect(subtitulo.textContent).toBe('Aba temporária da migração: some do menu quando a fila zerar. Nada foi apagado.');
  expect(subtitulo.dataset.fica).toBe('true');
  expect(screen.queryByRole('note')).toBeNull();
});
