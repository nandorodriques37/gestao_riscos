// @vitest-environment jsdom
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredRiskRecord } from './types';
import App from './App';

// Os três modos de Riscos dividem o cabeçalho e o filtro, e "+ Novo risco" fechado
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
let portfolio: Record<string, unknown[]>;
/** O que o servidor responde a "apague se ainda estiver em branco". */
let apagada: boolean;
let semRede: boolean;
let pedidos: string[];

// Cada teste monta o app inteiro. Com a máquina ocupada, só a primeira busca por
// papel já passa de 1 s, que é o limite padrão da espera.
configure({ asyncUtilTimeout: 10_000 });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/#tab=registro');
  linhas = [risco({ id: ANTIGO, risco: 'Falha no processo' })];
  portfolio = { pessoas: [], objetivos: [], krs: [], medicoes: [], iniciativas: [], marcos: [], acoes_risco: [] };
  apagada = true;
  semRede = false;
  pedidos = [];
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    if (metodo !== 'GET') pedidos.push(`${metodo} ${url}`);
    if (url === '/api/portfolio') return json(portfolio);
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

/** O grupo das linhas em branco, na Tabela; `null` quando não há nenhuma. */
const brancas = () => screen.queryByRole('group', { name: 'Linhas sem descrição' })?.textContent ?? null;

it('os três modos têm o mesmo cabeçalho: modos, CSV e "+ Novo risco"', async () => {
  render(<App />);
  await screen.findByRole('group', { name: 'Modo de leitura dos riscos' });
  for (const [nome, titulo] of [
    [/^Fila$/, 'Nenhum risco esperando fechamento'],
    [/^Tabela$/, 'O único risco mapeado ainda está sem nota'],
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
  expect(within(screen.getByRole('group', { name: 'Modo de leitura dos riscos' })).getAllByRole('button')).toHaveLength(3);
});

it('quem tinha o Rastro como última leitura cai na Fila, que faz o que ele fazia', async () => {
  localStorage.setItem('riskMatrix.modoRisco.v1', JSON.stringify('rastro'));
  render(<App />);
  await screen.findByRole('group', { name: 'Modo de leitura dos riscos' });
  expect(modo(/^Fila$/).getAttribute('aria-pressed')).toBe('true');
});

describe('o filtro é da aba, não do modo', () => {
  const busca = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar riscos' });

  it('trocar de modo muda a leitura e mantém o recorte', async () => {
    render(<App />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'processo' } });
    for (const nome of [/^Tabela$/, /^Análise$/, /^Fila$/]) {
      fireEvent.click(modo(nome));
      await waitFor(() => expect(modo(nome).getAttribute('aria-pressed')).toBe('true'));
      expect(busca().value, String(nome)).toBe('processo');
    }
  });

  it('"Faltam dados" abre a Tabela só com quem falta, sem a busca nem o recorte que havia', async () => {
    linhas = [risco({ id: ANTIGO, risco: 'Falha no processo', responsavel: 'Ana' }), risco({ id: 'r2', risco: 'Sem dono nenhum' })];
    render(<App />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'processo' } });
    const faltaDono = async () => {
      const quadro = await screen.findByRole('complementary', { name: 'Faltam dados' });
      await act(async () => { fireEvent.click(within(quadro).getByRole('button', { name: /^Dono/ })); });
    };
    const naTabela = () => [...document.querySelectorAll('.tabela-riscos tbody tr .rol-abrir')].map(b => b.textContent);
    await faltaDono();
    await waitFor(() => expect(naTabela()).toEqual(['Sem dono nenhum']));
    expect(busca().value).toBe('');
    // O quadro fica no pé da lista: sem subir, a lista nova abriria pelo fim.
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    // Vindo de um elo do Painel, o recorte sai: a lista pedida agora é outra.
    await act(async () => { window.location.hash = '#tab=registro&recorte=risco_sem_tratamento'; });
    await waitFor(() => expect(naTabela()).toHaveLength(2));
    await faltaDono();
    await waitFor(() => expect(naTabela()).toEqual(['Sem dono nenhum']));
    expect(window.location.hash).toBe('#tab=registro');
  });
});

it('do risco ao objetivo que ele protege: o link abre AQUELE objetivo no Plano', async () => {
  const objetivo = (id: string, descricao: string) => ({ id, descricao, status: 'ativo', version: 1, position: 0, indicador: '', unidade: '', baseline: null, meta: null, prazo: null, dono_id: null });
  portfolio = {
    ...portfolio,
    objetivos: [objetivo('o1', 'Margem'), objetivo('o2', 'Disponibilidade')],
    iniciativas: [{ id: 'i1', nome: 'Rever parâmetros', status: 'em_execucao', objetivo_id: 'o2', version: 1 }],
    acoes_risco: [{ id: 'a1', risco_id: ANTIGO, iniciativa_id: 'i1', descricao: 'x', status: 'aberta', triagem: 'acao', version: 1 }],
  };
  render(<App />);
  fireEvent.change(await screen.findByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'processo' } });
  fireEvent.click(await screen.findByRole('button', { name: 'O que foi feito: Falha no processo' }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Disponibilidade' })); });
  expect(await screen.findByRole('button', { name: 'Detalhe de Disponibilidade', expanded: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Detalhe de Margem', expanded: false })).toBeTruthy();
});

describe('"+ Novo risco" fechado sem preencher nada', () => {
  it('apaga a linha que tinha acabado de criar', async () => {
    const dialogo = await abrirNovo();
    expect(exclusoes()).toEqual([]);
    await fechar(dialogo);
    await waitFor(() => expect(exclusoes()).toEqual([`DELETE /api/records/${NOVO}?se_vazia=1`]));
    // Sem aviso de "risco excluído": não há o que desfazer.
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    // E ela sai da tela na hora, sem esperar a próxima leitura.
    fireEvent.click(modo(/^Tabela$/));
    expect(await screen.findByRole('button', { name: 'Falha no processo' })).toBeTruthy();
    await waitFor(() => expect(brancas()).toBeNull());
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
    await waitFor(() => expect(brancas()).toContain('1 linha'));
  });

  it('sem rede a linha fica, em branco, e ninguém é incomodado com erro', async () => {
    const dialogo = await abrirNovo();
    semRede = true;
    await fechar(dialogo);
    await waitFor(() => expect(exclusoes()).toHaveLength(1));
    fireEvent.click(modo(/^Tabela$/));
    await waitFor(() => expect(brancas()).toContain('1 linha'));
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
    expect((await screen.findByRole('button', { name: 'Desfazer' })).parentElement!.textContent).toContain('Risco excluído.');
    expect(exclusoes()).toEqual([`DELETE /api/records/${NOVO}`]);
  });

  it('linha em branco que já existia não é apagada por abrir e fechar', async () => {
    linhas = [risco({ id: ANTIGO, risco: '' })];
    localStorage.setItem('riskMatrix.modoRisco.v1', JSON.stringify('tabela'));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Descrever a ameaça' }));
    await fechar(await screen.findByRole('dialog', { name: 'Editar risco' }));
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(exclusoes()).toEqual([]);
  });
});
