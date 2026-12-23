// @vitest-environment jsdom
import { act, cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { guardNavigation } from './lib/navigation';

// Os atalhos que trocam de aba — paleta (iniciativa, tarefa) e "abrir
// iniciativa" — passam pelos guards, como `irPara`. Um guard que mora numa
// página (texto recusado na aba Anotações, imagem subindo) não abre diálogo
// que impeça a paleta de abrir; sem a pergunta, a aba desmontava e levava o
// texto junto.

const INI = '33333333-3333-4333-8333-333333333333';
const TAREFA = '44444444-4444-4444-8444-444444444444';

const iniciativa = {
  id: INI, version: 1, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', position: 0,
  objetivo_id: null, nome: 'Projeto Alfa', descricao: '', vetor: 'evitar_perda', fonte: 'manual', dono_id: null, recurso: '',
  esforco: null, impacto2: null, gravidade: null, esforco_dias: null, impacto_rs: null, confianca_impacto: 'estimado',
  inicio: null, fim_plano_original: null, fim_plano_atual: null, fim_real: null, status: 'planejada', resultado: '', obs: '',
};

const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });

// Cada teste monta o app inteiro. Com a máquina ocupada, só a primeira busca por
// papel já passa de 1 s, que é o limite padrão da espera.
configure({ asyncUtilTimeout: 10_000 });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/#tab=anotacoes');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/portfolio') {
      return json({ pessoas: [], objetivos: [], krs: [], medicoes: [], iniciativas: [iniciativa], marcos: [], acoes_risco: [] });
    }
    if (url.startsWith('/api/tasks')) return json([{ id: TAREFA, tarefa: 'Ligar para a Beta', tipo: '', status: 'A fazer', version: 1, anexos: [] }]);
    return json([]);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

async function escolherNaPaleta(termo: string, nome: RegExp) {
  await act(async () => { fireEvent.keyDown(window, { key: 'k', ctrlKey: true }); });
  const campo = screen.getByRole('combobox', { name: 'Buscar e navegar' });
  fireEvent.change(campo, { target: { value: termo } });
  fireEvent.click(await screen.findByRole('option', { name: nome }));
  // `canNavigate` é assíncrono: deixa a pergunta responder.
  await act(async () => { await new Promise(r => setTimeout(r, 0)); });
}

it('paleta → iniciativa e → tarefa perguntam aos guards antes de trocar de aba', async () => {
  const guard = vi.fn(() => false);
  const soltar = guardNavigation(guard);
  try {
    render(<App />);
    await escolherNaPaleta('alfa', /Projeto Alfa/);
    expect(guard).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#tab=anotacoes');

    await escolherNaPaleta('beta', /Ligar para a Beta/);
    expect(guard).toHaveBeenCalledTimes(2);
    expect(window.location.hash).toBe('#tab=anotacoes');
  } finally {
    soltar();
  }
});

it('com o guard dizendo "pode sair", a paleta abre a iniciativa', async () => {
  const guard = vi.fn(() => true);
  const soltar = guardNavigation(guard);
  try {
    render(<App />);
    await escolherNaPaleta('alfa', /Projeto Alfa/);
    expect(guard).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe(`#tab=iniciativas&iniciativa=${INI}`);
  } finally {
    soltar();
  }
});

it('a aba Tarefas também diz se está sincronizada', async () => {
  window.history.replaceState(null, '', '/#tab=tarefas');
  render(<App />);
  expect(await screen.findByText('sincronizado')).toBeTruthy();
});

it('o nome de quem usa é pedido num diálogo do app, e o chip passa a mostrá-lo', async () => {
  const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null);
  render(<App />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Quem é você?' })[0]);
  expect(prompt).not.toHaveBeenCalled();
  const campo = screen.getByRole('textbox', { name: 'Seu nome' });
  fireEvent.change(campo, { target: { value: 'Ana Souza' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
  expect(screen.queryByRole('dialog', { name: 'Quem é você?' })).toBeNull();
  expect(localStorage.getItem('riskMatrix.autor.v1')).toBe('Ana Souza');
  expect(screen.getAllByRole('button', { name: /Ana Souza/ }).length).toBeGreaterThan(0);
  prompt.mockRestore();
});

it('pela folha "Mais" do celular, o pedido de nome toma o lugar da folha', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /^Mais/ }));
  const folha = screen.getByRole('dialog', { name: 'Todas as seções' });
  fireEvent.click(within(folha).getByRole('button', { name: 'Quem é você?' }));
  expect(screen.queryByRole('dialog', { name: 'Todas as seções' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Quem é você?' })).toBeTruthy();
});

/** A seção é carregada sob demanda: o botão da leitura só existe depois. */
const leituraAberta = (nome: string) => screen.findByRole('button', { name: nome, pressed: true });

it('um recorte de Riscos abre a Tabela pelo endereço também, e não só pelo botão do Painel', async () => {
  localStorage.setItem('riskMatrix.modoRisco.v1', JSON.stringify('fila'));
  window.history.replaceState(null, '', '/#tab=registro&recorte=risco_sem_tratamento');
  render(<App />);
  expect(await leituraAberta('Tabela')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Limpar recorte' })).toBeTruthy();

  // Trocar para a Fila é escolha de quem usa: o recorte no endereço não a desfaz.
  fireEvent.click(screen.getByRole('button', { name: 'Fila' }));
  expect(await leituraAberta('Fila')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Limpar recorte' })).toBeNull();
});

it('voltar no navegador para um recorte de Riscos também abre a Tabela', async () => {
  localStorage.setItem('riskMatrix.modoRisco.v1', JSON.stringify('fila'));
  window.history.replaceState(null, '', '/#tab=registro');
  render(<App />);
  await leituraAberta('Fila');
  act(() => {
    window.history.replaceState(null, '', '/#tab=registro&recorte=risco_sem_tratamento');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(await leituraAberta('Tabela')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Limpar recorte' })).toBeTruthy();
});

it('o endereço da antiga Priorização abre a Matriz, e trocar de vista acerta o endereço', async () => {
  window.history.replaceState(null, '', '/#tab=priorizacao');
  render(<App />);
  expect(await leituraAberta('Matriz')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
  expect(await leituraAberta('Lista')).toBeTruthy();
  expect(window.location.hash).toBe('#tab=iniciativas');
  fireEvent.click(screen.getByRole('button', { name: 'Matriz' }));
  expect(await leituraAberta('Matriz')).toBeTruthy();
  expect(window.location.hash).toBe('#tab=iniciativas&vista=matriz');
});

it('"priorização" na paleta leva à Matriz, perguntando antes aos guards', async () => {
  const guard = vi.fn(() => true);
  const soltar = guardNavigation(guard);
  try {
    render(<App />);
    await escolherNaPaleta('priorização', /Matriz de priorização/);
    expect(guard).toHaveBeenCalledTimes(1);
    expect(await leituraAberta('Matriz')).toBeTruthy();
  } finally {
    soltar();
  }
});
