// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredRiskRecord } from './types';
import App from './App';

// Os quatro modos de Riscos dividem um cabeçalho só, e "+ Novo risco" fechado
// sem preencher nada não deixa linha em branco no registro.

const NOVO = '55555555-5555-4555-8555-555555555555';
const ANTIGO = '66666666-6666-4666-8666-666666666666';

function risco(r: Partial<StoredRiskRecord>): StoredRiskRecord {
  return {
    id: ANTIGO, version: 1, area: '', rotina: '', categoria: '', risco: '', resposta: '', probab: null, impact: null,
    acoes: '', acoes_itens: [], resultado: '', esforco: null, impacto2: null, gravidade: null, recurso: '', responsavel: '',
    status: '', obs: '', exposicao_rs: null, causa_raiz: '', situacao: '', data_situacao: null, ...r,
  };
}
const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** O registro como o servidor o tem; cada teste monta o seu. */
let linhas: StoredRiskRecord[];
/** O que o servidor responde a "apague se ainda estiver em branco". */
let apagada: boolean;
let semRede: boolean;
let pedidos: string[];

// As leituras carregam sob demanda. Sem isto, o tempo de carregar o módulo corre
// dentro da espera de 1 s do `findBy`, e a suíte falha com a máquina ocupada.
beforeAll(async () => {
  await Promise.all([
    import('./components/RegistroTab/FilaRiscos'), import('./components/RegistroTab/RegistroTab'),
    import('./components/RastroTab/RastroTab'), import('./components/GraficosTab/GraficosTab'),
  ]);
}, 30_000);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/#tab=registro');
  linhas = [risco({ id: ANTIGO, risco: 'Falha no processo' })];
  apagada = true;
  semRede = false;
  pedidos = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    if (metodo !== 'GET') pedidos.push(`${metodo} ${url}`);
    if (url === '/api/portfolio') {
      return json({ pessoas: [], objetivos: [], krs: [], medicoes: [], iniciativas: [], marcos: [], acoes_risco: [] });
    }
    if (url === '/api/records' && metodo === 'POST') { const r = risco({ id: NOVO }); linhas = [...linhas, r]; return json(r); }
    if (url === '/api/records') return json(linhas);
    if (url === `/api/records/${NOVO}?se_vazia=1` && metodo === 'DELETE') {
      if (semRede) throw new TypeError('Failed to fetch');
      if (apagada) linhas = linhas.filter(r => r.id !== NOVO);
      return json({ apagada });
    }
    if (url === '/api/portfolio/salvar-risco' && metodo === 'POST') {
      const salvo = { ...linhas.find(r => r.id === NOVO)!, risco: 'Atraso no CD', version: 2 };
      linhas = linhas.map(r => (r.id === NOVO ? salvo : r));
      return json({ record: salvo, plano: { linhas: [], erros: [], resumo: '' }, acoes: [] });
    }
    return json([]);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const exclusoes = () => pedidos.filter(p => p.startsWith('DELETE'));
const modo = (nome: RegExp) => within(screen.getByRole('group', { name: 'Modo de leitura dos riscos' })).getByRole('button', { name: nome });

async function abrirNovo() {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '+ Novo risco' }));
  return screen.findByRole('dialog', { name: 'Editar risco' });
}
const fechar = (dialogo: HTMLElement) => act(async () => { fireEvent.click(within(dialogo).getByRole('button', { name: 'Fechar' })); });

it('os quatro modos têm o mesmo cabeçalho: modos, CSV e "+ Novo risco"', async () => {
  render(<App />);
  await screen.findByRole('group', { name: 'Modo de leitura dos riscos' });
  for (const [nome, titulo] of [
    [/^Fila$/, 'Nenhum risco esperando fechamento'],
    [/^Tabela$/, '1 risco sem tratamento'],
    [/^Rastro/, '0 riscos têm tratamento'],
    [/^Análise$/, 'Nenhum risco crítico'],
  ] as const) {
    fireEvent.click(modo(nome));
    expect((await screen.findByRole('heading', { level: 1, name: titulo })), titulo).toBeTruthy();
    const cabecalho = document.querySelector<HTMLElement>('.page-bar')!;
    expect(document.querySelectorAll('.page-bar')).toHaveLength(1);
    expect(cabecalho.querySelector('.page-kicker')?.textContent).toBe('Riscos');
    expect(modo(nome).getAttribute('aria-pressed')).toBe('true');
    expect(within(cabecalho).getByRole('button', { name: '↓ CSV' })).toBeTruthy();
    expect(within(cabecalho).getByRole('button', { name: '+ Novo risco' })).toBeTruthy();
  }
});

describe('"+ Novo risco" fechado sem preencher nada', () => {
  it('apaga a linha que tinha acabado de criar', async () => {
    const dialogo = await abrirNovo();
    expect(exclusoes()).toEqual([]);
    await fechar(dialogo);
    await waitFor(() => expect(exclusoes()).toEqual([`DELETE /api/records/${NOVO}?se_vazia=1`]));
    // Sem aviso de "registro excluído": não há o que desfazer.
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    // E ela sai da tela na hora, sem esperar a próxima leitura.
    fireEvent.click(modo(/^Tabela$/));
    await waitFor(() => expect(document.querySelectorAll('.risk-table tbody tr')).toHaveLength(1));
  });

  it('sair pelo Voltar do navegador vale como fechar', async () => {
    await abrirNovo();
    act(() => {
      window.history.replaceState(null, '', '/#tab=registro');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar risco' })).toBeNull());
    await waitFor(() => expect(exclusoes()).toEqual([`DELETE /api/records/${NOVO}?se_vazia=1`]));
  });

  it('clique duplo cria uma linha só: a primeira ficaria em branco, sem ninguém para apagá-la', async () => {
    render(<App />);
    const botao = await screen.findByRole('button', { name: '+ Novo risco' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    await fechar(await screen.findByRole('dialog', { name: 'Editar risco' }));
    await waitFor(() => expect(exclusoes()).toHaveLength(1));
    expect(pedidos.filter(p => p === 'POST /api/records')).toHaveLength(1);
    // Terminada a criação, o botão volta a criar.
    await act(async () => { fireEvent.click(botao); });
    expect(pedidos.filter(p => p === 'POST /api/records')).toHaveLength(2);
  });

  it('se o servidor diz que ela já tem conteúdo, a linha fica', async () => {
    apagada = false;
    const dialogo = await abrirNovo();
    await fechar(dialogo);
    await waitFor(() => expect(exclusoes()).toHaveLength(1));
    fireEvent.click(modo(/^Tabela$/));
    await waitFor(() => expect(document.querySelectorAll('.risk-table tbody tr')).toHaveLength(2));
  });

  it('sem rede a linha fica, em branco, e ninguém é incomodado com erro', async () => {
    const dialogo = await abrirNovo();
    semRede = true;
    await fechar(dialogo);
    await waitFor(() => expect(exclusoes()).toHaveLength(1));
    fireEvent.click(modo(/^Tabela$/));
    await waitFor(() => expect(document.querySelectorAll('.risk-table tbody tr')).toHaveLength(2));
    expect(document.querySelector('.error-banner')).toBeNull();
  });

  it('depois de salvar, fechar não pede exclusão nenhuma', async () => {
    const dialogo = await abrirNovo();
    fireEvent.change(dialogo.querySelector('textarea')!, { target: { value: 'Atraso no CD' } });
    await act(async () => { fireEvent.click(within(dialogo).getByRole('button', { name: 'Salvar e fechar' })); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar risco' })).toBeNull());
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(exclusoes()).toEqual([]);
  });

  it('"Excluir risco" no formulário novo apaga uma vez só, pelo caminho com desfazer', async () => {
    const dialogo = await abrirNovo();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Excluir risco' }));
    const confirmacao = await screen.findByRole('dialog', { name: /^Excluir o risco/ });
    await act(async () => { fireEvent.click(within(confirmacao).getByRole('button', { name: 'Excluir risco' })); });
    expect(await screen.findByRole('button', { name: 'Desfazer' })).toBeTruthy();
    expect(exclusoes()).toEqual([`DELETE /api/records/${NOVO}`]);
  });

  it('linha em branco que já existia não é apagada por abrir e fechar', async () => {
    linhas = [risco({ id: ANTIGO, risco: '' })];
    localStorage.setItem('riskMatrix.modoRisco.v1', JSON.stringify('tabela'));
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.risk-table tbody tr')).toHaveLength(1));
    fireEvent.click(document.querySelector('.risk-table tbody tr')!);
    await fechar(await screen.findByRole('dialog', { name: 'Editar risco' }));
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(exclusoes()).toEqual([]);
  });
});
