// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';

// A Triagem sai do menu com a fila zerada e volta com item novo — e o link
// direto (#tab=triagem) continua abrindo a aba.

const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
const acao = (triagem: string) => ({
  id: `a-${Math.random()}`, version: 1, created_at: '', updated_at: '', position: 0, risco_id: null, iniciativa_id: null,
  descricao: 'x', dono_id: null, prazo: null, indicador_sucesso: '', status: 'aberta', triagem,
});

// Cada teste monta o app inteiro. Com a máquina ocupada, só a primeira busca por
// papel já passa de 1 s, que é o limite padrão da espera.
configure({ asyncUtilTimeout: 10_000 });

function servir(acoes: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/portfolio') return json({ pessoas: [], objetivos: [], krs: [], medicoes: [], iniciativas: [], marcos: [], acoes_risco: acoes });
    return json([]);
  }));
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

const botoesTriagem = () => screen.queryAllByRole('button', { name: /^Triagem/ });

it('fila zerada com a migração feita: sem destino Triagem; com item novo, ele aparece', async () => {
  servir([acao('acao'), acao('rotina')]);
  window.history.replaceState(null, '', '/#tab=tarefas');
  const { unmount } = render(<App />);
  await act(async () => { await new Promise(r => setTimeout(r, 20)); });
  expect(botoesTriagem()).toHaveLength(0);
  unmount();

  servir([acao('acao'), acao('')]);
  render(<App />);
  await waitFor(() => expect(botoesTriagem().length).toBeGreaterThan(0));
});

it('o link direto #tab=triagem abre a aba mesmo com a fila zerada, e ela sai do menu ao sair de lá', async () => {
  servir([acao('acao')]);
  window.history.replaceState(null, '', '/#tab=triagem');
  render(<App />);
  await waitFor(() => expect(botoesTriagem().length).toBeGreaterThan(0));
  expect(botoesTriagem().some(b => b.getAttribute('aria-current') === 'page')).toBe(true);

  await act(async () => { window.location.hash = '#tab=painel'; });
  await waitFor(() => expect(botoesTriagem()).toHaveLength(0));
});
