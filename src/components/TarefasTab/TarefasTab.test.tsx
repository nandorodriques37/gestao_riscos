// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredRiskRecord, StoredTask } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { useTasks } from '../../hooks/useTasks';
import { TarefasTab } from './TarefasTab';
import { hojeISO } from '../../lib/portfolioMetrics';
import { RecorteContext } from '../common/recorte';

// Aqui o hook é o de verdade e só o `fetch` é falso: o que se confere é o
// caminho inteiro — a tela pede, o servidor recusa com 422, a tela volta.

const CHEIO = 'O Agora dessa pessoa já tem 3 tarefas. Conclua ou passe uma para o Próximo.';

function tarefa(p: Partial<StoredTask>): StoredTask {
  return {
    id: 't', tipo: '', tarefa: 'Tarefa', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [],
    ...p,
  };
}

const PESSOAS = [
  { id: 'p1', nome: 'João Fernando', ativo: true },
  { id: 'p2', nome: 'Hugo Braga', ativo: true },
] as unknown as Pessoa[];

const RISCO_CRITICO = { id: 'rc', risco: 'Ruptura', probab: 4, impact: 4 } as unknown as StoredRiskRecord;

const PF = {
  portfolio: { pessoas: PESSOAS, iniciativas: [], acoes_risco: [] },
  error: null,
  criarERetornar: vi.fn(),
} as unknown as UsePortfolio;

let servidor: StoredTask[];
let chamadas: { metodo: string; url: string; corpo?: Record<string, unknown> }[];
let recusarFila: boolean;
let recusarCriacao: boolean;
let recusarLote: string | null;

function resposta(status: number, corpo: unknown) {
  return Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } }));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  recusarFila = false;
  recusarCriacao = false;
  recusarLote = null;
  chamadas = [];
  servidor = [
    tarefa({ id: 'a', tarefa: 'Plano de excessos', dono_id: 'p1', fila: 'proximo', prazo: '2099-01-01' }),
    tarefa({ id: 'b', tarefa: 'Mitigar ruptura', dono_id: null, risco_id: 'rc' }),
  ];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const corpo = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
    chamadas.push({ metodo, url, corpo });
    if (metodo === 'GET') return resposta(200, servidor);
    if (metodo === 'POST' && url.endsWith('/tasks/converter-obs')) {
      const { itens } = corpo as { itens: { id: string }[] };
      const ids = new Set(itens.map(i => i.id));
      servidor = servidor.map(t => (ids.has(t.id) ? { ...t, quem_aguarda: 'V360', origem: 'Grupo Alta', version: t.version + 1 } : t));
      return resposta(200, { tarefas: servidor.filter(t => ids.has(t.id)) });
    }
    if (metodo === 'POST' && url.endsWith('/tasks/lote')) {
      if (recusarLote) return resposta(422, { error: recusarLote, code: 'limite_agora' });
      const { itens, acao } = corpo as { itens: { id: string }[]; acao: Partial<StoredTask> };
      const ids = new Set(itens.map(i => i.id));
      servidor = servidor.map(t => (ids.has(t.id) ? { ...t, ...acao, version: t.version + 1 } : t));
      return resposta(200, { tarefas: servidor.filter(t => ids.has(t.id)) });
    }
    if (metodo === 'POST') {
      if (recusarCriacao) return resposta(422, { error: CHEIO, code: 'limite_agora' });
      const nova = tarefa({ ...(corpo as Partial<StoredTask>), id: 'nova' });
      servidor = [...servidor, nova];
      return resposta(201, nova);
    }
    if (metodo === 'PATCH') {
      const id = decodeURIComponent(url.split('/').pop() ?? '');
      if (recusarFila && corpo && 'fila' in corpo) return resposta(422, { error: CHEIO, code: 'limite_agora' });
      const atual = servidor.find(t => t.id === id)!;
      const { expectedVersion: _v, ...patch } = corpo ?? {};
      const novo = { ...atual, ...patch, version: atual.version + 1 } as StoredTask;
      servidor = servidor.map(t => (t.id === id ? novo : t));
      return resposta(200, novo);
    }
    return resposta(204, {});
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Aba({ onAbrirRisco, autor, ids, pf = PF }: { pf?: UsePortfolio; onAbrirRisco?: (id: string) => void; autor?: string; ids?: Set<string> | null }) {
  const tarefas = useTasks();
  const [selecionada, setSelecionada] = useState<string | null>(null);
  return (
    <TarefasTab
      records={[RISCO_CRITICO]}
      pf={pf}
      tarefas={tarefas}
      selecionada={selecionada}
      onSelecionar={setSelecionada}
      onAbrirRisco={onAbrirRisco}
      autor={autor}
      idsDoRecorte={ids}
      recorte={ids ? 'tarefa_sem_dono' : null}
    />
  );
}

const titulo = () => screen.getByRole('heading', { level: 1 }).textContent;
const tituloE = (texto: string) => waitFor(() => expect(titulo()).toBe(texto));
/** A lista: a mesma no computador e no celular. */
const lista = () => within(screen.getByRole('region', { name: 'Tarefas' }));
const nome = (titulo: string) => ({ name: `Editar tarefa: ${titulo}` });
const naLista = (titulo: string) => lista().queryByRole('button', nome(titulo));
const pilulas = () => within(screen.getByRole('group', { name: 'Recorte das tarefas' }));
/** O que não é urgente nasce recolhido. */
const abrirDepois = () => fireEvent.click(lista().getByRole('button', { name: 'Depois', expanded: false }));
const agrupar = (por: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Agrupar a lista' }), { target: { value: por } });

async function abrir(onAbrirRisco?: (id: string) => void) {
  render(<Aba onAbrirRisco={onAbrirRisco} />);
  await screen.findByRole('button', nome('Plano de excessos'));
}

/** Pelo ⋯ da linha, que por fila é o caminho: a coluna Fila sai. */
function mover(titulo: string, fila: string) {
  fireEvent.click(lista().getByRole('button', { name: `Mover tarefa: ${titulo}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: fila }));
}

describe('troca de fila pela linha', () => {
  it('grava a fila no servidor e a tarefa passa de seção', async () => {
    await abrir();
    expect(lista().getByRole('group', { name: 'Próximo' }).contains(naLista('Plano de excessos'))).toBe(true);
    mover('Plano de excessos', 'Agora');
    await waitFor(() => expect(lista().getByRole('group', { name: 'Agora' }).contains(naLista('Plano de excessos'))).toBe(true));
    const patch = chamadas.find(c => c.metodo === 'PATCH');
    expect(patch?.corpo).toMatchObject({ fila: 'agora' });
    expect(servidor.find(t => t.id === 'a')?.fila).toBe('agora');
  });

  it('com o Agora cheio o servidor recusa (422): a escolha é desfeita e a mensagem dele aparece', async () => {
    recusarFila = true;
    await abrir();
    // Agrupada por pessoa, a fila é um seletor na própria linha.
    agrupar('responsavel');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir todos' }));
    const seletor = () => lista().getByRole('combobox', { name: 'Fila de: Plano de excessos' }) as HTMLSelectElement;
    fireEvent.change(seletor(), { target: { value: 'agora' } });

    // O aviso fixo na base (role=alert) traz o texto do servidor, sem tradução.
    expect((await screen.findByRole('alert')).textContent).toContain(CHEIO);
    expect(seletor().value).toBe('proximo');
    // E não tentou de novo: 422 não se resolve repetindo.
    await new Promise(r => setTimeout(r, 50));
    expect(chamadas.filter(c => c.metodo === 'PATCH')).toHaveLength(1);
  });

  it('"Declarar dono" grava dono_id pela própria linha', async () => {
    await abrir();
    abrirDepois();
    fireEvent.change(lista().getByRole('combobox', { name: 'Declarar dono de: Mitigar ruptura' }), { target: { value: 'p2' } });
    await waitFor(() => expect(servidor.find(t => t.id === 'b')?.dono_id).toBe('p2'));
    await waitFor(() => expect(lista().queryByRole('combobox', { name: /Declarar dono de: Mitigar/ })).toBeNull());
  });
});

describe('fila: o que se evita e o que se desfaz', () => {
  it('com o Agora da pessoa cheio, a opção Agora vem desabilitada e diz o porquê', async () => {
    servidor = [
      ...servidor,
      ...['x1', 'x2', 'x3', 'x4'].map(id => tarefa({ id, tarefa: `Agora ${id}`, dono_id: 'p1', fila: 'agora', prazo: '2099-01-01' })),
    ];
    await abrir();
    agrupar('responsavel');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir todos' }));
    const seletor = lista().getByRole('combobox', { name: 'Fila de: Plano de excessos' });
    const agora = within(seletor).getByRole('option', { name: /Agora/ }) as HTMLOptionElement;
    expect(agora.disabled).toBe(true);
    expect(agora.textContent).toBe('Agora — cheio, 4 de 3');
    // E a faixa do grupo mostra o número real, não "cheio".
    expect(lista().getByLabelText('Agora acima do limite: 4 de 3')).toBeTruthy();
  });

  it('"Tentar novamente" reenvia a troca de fila que falhou', async () => {
    recusarFila = true;
    await abrir();
    mover('Plano de excessos', 'Agora');
    const alerta = await screen.findByRole('alert');
    recusarFila = false;
    fireEvent.click(within(alerta).getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(servidor.find(t => t.id === 'a')?.fila).toBe('agora'));
    expect(chamadas.filter(c => c.metodo === 'PATCH')).toHaveLength(2);
  });

  it('concluir oferece desfazer, e desfazer devolve o status de antes', async () => {
    servidor = servidor.map(t => (t.id === 'a' ? { ...t, status: 'Em andamento' } : t));
    await abrir();
    fireEvent.click(lista().getByRole('button', { name: 'Concluir tarefa: Plano de excessos' }));
    const aviso = (await screen.findByText('Concluída', { selector: 'strong' })).closest('.undo-snackbar') as HTMLElement;
    await waitFor(() => expect(servidor.find(t => t.id === 'a')?.status).toBe('Concluída'));
    fireEvent.click(within(aviso).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(servidor.find(t => t.id === 'a')?.status).toBe('Em andamento'));
  });

  it('"+ Nova" de uma coluna do quadro nasce naquela fila', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Quadro' }));
    const proximo = await screen.findByRole('region', { name: /^Próximo:/ });
    fireEvent.click(within(proximo).getByRole('button', { name: 'Nova tarefa em Próximo' }));
    const modal = await screen.findByRole('dialog', { name: 'Nova tarefa' });
    expect((within(modal).getByLabelText('Fila') as HTMLSelectElement).value).toBe('proximo');
  });
});

describe('o que a aba afirma', () => {
  it('título pelo achado mais grave: mitigação de risco crítico sem dono', async () => {
    await abrir();
    expect(titulo()).toBe('1 mitigação de risco crítico não tem dono');
    // Só o achado leva a tinta de alerta, não a frase inteira.
    expect(document.querySelector('.page-title em')!.textContent).toBe('1 mitigação de risco crítico');
  });

  it('os números são as pílulas da barra, e a GUT não volta', async () => {
    await abrir();
    expect(pilulas().getAllByRole('button').map(b => b.textContent))
      .toEqual(['Abertas2', 'Atrasadas0', 'Sem dono1', 'Sem prazo1', 'Encerradas0', 'Todas2']);
    expect(screen.queryByText(/GUT/)).toBeNull();
  });

  it('"Depois" abre recolhido, e a faixa diz o que ele esconde', async () => {
    await abrir();
    expect(naLista('Mitigar ruptura')).toBeNull();
    const faixa = lista().getByRole('group', { name: 'Depois' });
    expect(faixa.textContent).toContain('1 em risco crítico');
    expect(faixa.textContent).toContain('1 sem dono');
    expect(faixa.textContent).toContain('1 sem prazo');
    abrirDepois();
    expect(naLista('Mitigar ruptura')).toBeTruthy();
  });

  it('a Lista abre agrupada por fila, e o agrupamento mora na chave v2', async () => {
    await abrir();
    expect((screen.getByRole('combobox', { name: 'Agrupar a lista' }) as HTMLSelectElement).value).toBe('fila');
    expect(localStorage.getItem('riskMatrix.tasks.listGroupBy.v2')).toBe('"fila"');
  });
});

describe('cabeçalho da aba', () => {
  const vistas = () => within(screen.getByRole('group', { name: 'Modo de visualização' }))
    .getAllByRole('button').map(b => b.textContent);

  it('vistas, CSV e "+ Nova tarefa" no cabeçalho; sem faixa fora da Semana', async () => {
    await abrir();
    const cabecalho = document.querySelector<HTMLElement>('.page-bar')!;
    expect(vistas()).toEqual(['Lista', 'Quadro', 'Planilha']);
    expect(cabecalho.contains(screen.getByRole('group', { name: 'Modo de visualização' }))).toBe(true);
    expect(within(cabecalho).getByRole('button', { name: '↓ CSV' })).toBeTruthy();
    expect(within(cabecalho).getByRole('button', { name: '+ Nova tarefa' })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('com Observações a converter, CSV e conversão dividem o menu "Mais"', async () => {
    servidor = [...servidor, tarefa({ id: 'o', tarefa: 'Lead time', dono_id: 'p1', prazo: '2099-01-01', obs: 'Quem aguarda: V360' })];
    await abrir();
    expect(screen.queryByRole('button', { name: '↓ CSV' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    expect(screen.getAllByRole('menuitem').map(b => b.textContent))
      .toEqual(['↓ Exportar CSV', 'Preencher a partir das Observações · 1']);
  });

  it('o subtítulo diz o que o título não disse', async () => {
    servidor = [...servidor, tarefa({ id: 'v', tarefa: 'Vencida', dono_id: 'p2', prazo: diasDaqui(-10) })];
    await abrir();
    expect(document.querySelector('.page-subtitle')!.textContent).toBe('A única atrasada venceu há 10 dias e é de Hugo Braga.');
  });

  it('na Lista, a contagem e "Recolher todos" moram na barra', async () => {
    await abrir();
    expect(screen.getByText('2 de 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher todos' }));
    expect(naLista('Plano de excessos')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir todos' }));
    expect(naLista('Plano de excessos')).toBeTruthy();
    expect(naLista('Mitigar ruptura')).toBeTruthy();
  });
});

describe('recorte que chega de um atalho', () => {
  function Recortada({ limpar }: { limpar: () => void }) {
    const [ids, setIds] = useState<Set<string> | null>(new Set(['b']));
    return (
      <RecorteContext.Provider value={ids ? { texto: 'Trabalho sem dono: 1 item', limpar: () => { limpar(); setIds(null); } } : null}>
        <Aba autor="João Fernando" ids={ids} />
      </RecorteContext.Provider>
    );
  }

  it('a Semana não aplica recorte: quem abriria nela cai na Lista recortada, e limpar não troca de vista', async () => {
    render(<Recortada limpar={() => {}} />);
    await screen.findByRole('button', nome('Mitigar ruptura'));
    expect(screen.getByRole('button', { name: 'Lista', pressed: true })).toBeTruthy();
    expect(naLista('Plano de excessos')).toBeNull();
    // A preferência gravada não muda por causa de um atalho.
    expect(localStorage.getItem('riskMatrix.tasks.view.v2')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar recorte' }));
    expect(await screen.findByRole('button', nome('Plano de excessos'))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Lista', pressed: true })).toBeTruthy();
  });

  it('chega inteiro, sem o filtro que ficou na aba; o que se filtrar depois vale por cima', async () => {
    sessionStorage.setItem('riskMatrix.session.tarefas.busca', '"excessos"');
    sessionStorage.setItem('riskMatrix.session.tarefas.pilula', '"atrasadas"');
    render(<Recortada limpar={() => {}} />);
    await screen.findByRole('button', nome('Mitigar ruptura'));
    expect(pilulas().getByRole('button', { name: /^Todas/, pressed: true }).textContent).toBe('Todas1');
    fireEvent.click(pilulas().getByRole('button', { name: /^Encerradas/ }));
    expect(screen.getByText('Nenhuma tarefa com esses filtros')).toBeTruthy();
    // Sair do recorte devolve a pílula que estava antes dele.
    fireEvent.click(screen.getByRole('button', { name: 'Limpar recorte' }));
    expect(pilulas().getByRole('button', { name: /^Atrasadas/, pressed: true })).toBeTruthy();
  });

  it('ir para a Semana solta o recorte', async () => {
    const limpar = vi.fn();
    render(<Recortada limpar={limpar} />);
    await screen.findByRole('button', nome('Mitigar ruptura'));
    fireEvent.click(screen.getByRole('button', { name: 'Semana' }));
    expect(limpar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(titulo()).toMatch(/sua semana/i));
  });
});

describe('recortes da aba', () => {
  beforeEach(() => {
    servidor = [
      ...servidor,
      tarefa({ id: 'c', tarefa: 'Relatório entregue', dono_id: 'p1', status: 'Concluída' }),
      tarefa({ id: 'd', tarefa: 'Conferir prazo vencido', dono_id: 'p1', prazo: '2020-01-01' }),
    ];
  });

  it('abre só nas abertas, com a situação gravada na chave nova', async () => {
    await abrir();
    expect(pilulas().getByRole('button', { name: /^Abertas/, pressed: true })).toBeTruthy();
    expect(lista().queryByRole('group', { name: 'Encerradas' })).toBeNull();
    fireEvent.click(pilulas().getByRole('button', { name: /^Todas/, description: 'Abertas e encerradas' }));
    // Encerradas abre recolhido: o grupo existe, as linhas não aparecem.
    expect(lista().getByRole('button', { name: 'Encerradas', expanded: false })).toBeTruthy();
    expect(naLista('Relatório entregue')).toBeNull();
    expect(localStorage.getItem('riskMatrix.tasks.situacao.v1')).toBe('"todas"');
  });

  it('a pílula recorta às linhas que conta, e clicar de novo volta às abertas', async () => {
    await abrir();
    const atrasadas = pilulas().getByRole('button', { name: /^Atrasadas/ });
    expect(atrasadas.textContent).toBe('Atrasadas1');
    fireEvent.click(atrasadas);
    // Recortada, nada fica recolhido: "Depois" esconderia o que a pílula achou.
    expect(naLista('Conferir prazo vencido')).toBeTruthy();
    expect(naLista('Plano de excessos')).toBeNull();
    expect(lista().queryByRole('button', { name: 'Depois' })).toBeNull();
    fireEvent.click(atrasadas);
    expect(naLista('Plano de excessos')).toBeTruthy();
    expect(pilulas().getByRole('button', { name: /^Abertas/, pressed: true })).toBeTruthy();
  });

  it('"Encerradas" mostra as linhas, não um grupo recolhido', async () => {
    await abrir();
    fireEvent.click(pilulas().getByRole('button', { name: /^Encerradas/ }));
    expect(naLista('Relatório entregue')).toBeTruthy();
  });

  it('"Minhas" é de quem usa o app; sem a ficha, a pílula deixada na sessão volta às abertas', async () => {
    sessionStorage.setItem('riskMatrix.session.tarefas.pilula', '"minhas"');
    localStorage.setItem('riskMatrix.tasks.view.v2', '"lista"');
    render(<Aba autor="João Fernando" />);
    await screen.findByRole('button', nome('Plano de excessos'));
    expect(pilulas().getByRole('button', { name: /^Minhas/, pressed: true }).textContent).toBe('Minhas2');
    expect(naLista('Mitigar ruptura')).toBeNull();
    cleanup();
    await abrir();
    expect(pilulas().getByRole('button', { name: /^Abertas/, pressed: true })).toBeTruthy();
  });

  it('a busca acha dentro do que estava recolhido, e "Limpar" devolve a lista', async () => {
    await abrir();
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar tarefas' }), { target: { value: 'ruptura' } });
    expect(await screen.findByRole('button', nome('Mitigar ruptura'))).toBeTruthy();
    // As outras pílulas passam a contar o que a busca deixou.
    expect(pilulas().getByRole('button', { name: /^Abertas/ }).textContent).toBe('Abertas1');
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(await screen.findByRole('button', nome('Plano de excessos'))).toBeTruthy();
    expect(naLista('Mitigar ruptura')).toBeNull();
  });

  it('Prazo ordena crescente, decrescente e volta à ordem de trabalho', async () => {
    await abrir();
    agrupar('nenhum');
    const ordem = () => lista().getAllByRole('button', { name: /^Editar tarefa/ }).map(b => b.textContent);
    const prazo = () => lista().getByRole('button', { name: 'Ordenar por prazo' });
    const deTrabalho = ordem();
    expect(deTrabalho).toEqual(['Plano de excessos', 'Conferir prazo vencido', 'Mitigar ruptura']);
    fireEvent.click(prazo());
    expect(ordem()).toEqual(['Conferir prazo vencido', 'Plano de excessos', 'Mitigar ruptura']);
    fireEvent.click(prazo());
    expect(ordem()).toEqual(['Plano de excessos', 'Conferir prazo vencido', 'Mitigar ruptura']);
    expect(prazo().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(prazo());
    expect(ordem()).toEqual(deTrabalho);
    expect(prazo().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('criação por rascunho', () => {
  async function abrirNova() {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: '+ Nova tarefa' }));
    return screen.findByRole('dialog', { name: 'Nova tarefa' });
  }

  it('abrir o modal não cria nada no servidor', async () => {
    await abrirNova();
    expect(chamadas.some(c => c.metodo === 'POST')).toBe(false);
    expect(servidor).toHaveLength(2);
  });

  it('fechar sem preencher não deixa tarefa vazia para trás', async () => {
    const modal = await abrirNova();
    fireEvent.click(within(modal).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nova tarefa' })).toBeNull());
    expect(chamadas.some(c => c.metodo === 'POST')).toBe(false);
  });

  it('criar em branco mostra o que falta, campo a campo, e não grava', async () => {
    const modal = await abrirNova();
    fireEvent.click(within(modal).getByRole('button', { name: 'Criar tarefa' }));
    expect(await within(modal).findByText('Diga o que precisa ser feito.')).toBeTruthy();
    expect(within(modal).getByText('Escolha quem responde por esta tarefa.')).toBeTruthy();
    expect(within(modal).getByText('Defina o prazo combinado.')).toBeTruthy();
    expect(chamadas.some(c => c.metodo === 'POST')).toBe(false);
    expect(document.activeElement?.id).toBe('campo-tarefa');
    // Corrigir o campo apaga o aviso dele, e só dele.
    fireEvent.change(within(modal).getByLabelText('Tarefa'), { target: { value: 'Revisar pedido' } });
    expect(within(modal).queryByText('Diga o que precisa ser feito.')).toBeNull();
    expect(within(modal).getByText('Defina o prazo combinado.')).toBeTruthy();
  });

  it('com título, dono e prazo, cria a tarefa — uma vez — e fecha', async () => {
    const modal = await abrirNova();
    fireEvent.change(within(modal).getByLabelText('Tarefa'), { target: { value: 'Revisar pedido' } });
    fireEvent.change(within(modal).getByLabelText('Responsável'), { target: { value: 'joão fernando' } });
    fireEvent.change(within(modal).getByLabelText('Prazo'), { target: { value: '2026-12-20' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Criar tarefa' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nova tarefa' })).toBeNull());
    const posts = chamadas.filter(c => c.metodo === 'POST');
    expect(posts).toHaveLength(1);
    // Casa a ficha existente por nome (sem acento e caixa) — não cria pessoa nova.
    expect(posts[0].corpo).toMatchObject({ tarefa: 'Revisar pedido', prazo: '2026-12-20', dono_id: 'p1', fila: 'depois' });
    expect(PF.criarERetornar).not.toHaveBeenCalled();
    expect(servidor.map(t => t.tarefa)).toContain('Revisar pedido');
  });

  it('o servidor pode recusar (422): a mensagem aparece no modal e o rascunho fica', async () => {
    recusarCriacao = true;
    const modal = await abrirNova();
    fireEvent.change(within(modal).getByLabelText('Tarefa'), { target: { value: 'Revisar pedido' } });
    fireEvent.change(within(modal).getByLabelText('Responsável'), { target: { value: 'João Fernando' } });
    fireEvent.change(within(modal).getByLabelText('Prazo'), { target: { value: '2026-12-20' } });
    fireEvent.change(within(modal).getByLabelText('Fila'), { target: { value: 'agora' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Criar tarefa' }));
    // A recusa do Agora fica junto do campo Fila, e não oferece "Recarregar".
    expect((await within(modal).findByText(CHEIO)).id).toBe('erro-fila');
    expect(within(modal).queryByRole('button', { name: 'Recarregar versão atual' })).toBeNull();
    expect((within(modal).getByLabelText('Tarefa') as HTMLTextAreaElement).value).toBe('Revisar pedido');
  });

  it('"Criar e adicionar outra" grava, fica aberto e recomeça com o mesmo dono, fila e prazo', async () => {
    const modal = await abrirNova();
    fireEvent.change(within(modal).getByLabelText('Tarefa'), { target: { value: 'Primeira' } });
    fireEvent.change(within(modal).getByLabelText('Responsável'), { target: { value: 'Hugo Braga' } });
    fireEvent.change(within(modal).getByLabelText('Prazo'), { target: { value: '2026-12-21' } });
    fireEvent.change(within(modal).getByLabelText('Fila'), { target: { value: 'proximo' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Criar e adicionar outra' }));

    expect(await within(modal).findByText('1 tarefa criada — escreva a próxima')).toBeTruthy();
    expect((within(modal).getByLabelText('Tarefa') as HTMLTextAreaElement).value).toBe('');
    expect((within(modal).getByLabelText('Responsável') as HTMLInputElement).value).toBe('Hugo Braga');

    fireEvent.change(within(modal).getByLabelText('Tarefa'), { target: { value: 'Segunda' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Criar tarefa' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nova tarefa' })).toBeNull());

    const posts = chamadas.filter(c => c.metodo === 'POST').map(c => c.corpo);
    expect(posts).toHaveLength(2);
    // A segunda leva o que ficou igual à primeira: medir o patch contra a
    // tarefa recém-criada mandaria só o título.
    expect(posts[1]).toMatchObject({ tarefa: 'Segunda', dono_id: 'p2', prazo: '2026-12-21', fila: 'proximo' });
  });
});

describe('modal da mitigação', () => {
  async function abrirMitigacao(onAbrirRisco?: (id: string) => void) {
    await abrir(onAbrirRisco);
    abrirDepois();
    fireEvent.click(lista().getByRole('button', { name: 'Editar tarefa: Mitigar ruptura' }));
    return screen.findByRole('dialog', { name: 'Mitigação' });
  }

  it('chama-se Mitigação, diz qual risco e exclui como mitigação', async () => {
    const modal = await abrirMitigacao();
    expect(within(modal).getByText('Ruptura')).toBeTruthy();
    expect(within(modal).getByRole('button', { name: 'Excluir mitigação' })).toBeTruthy();
    // Sem destino para o atalho, ele não aparece.
    expect(within(modal).queryByRole('button', { name: 'Abrir o risco →' })).toBeNull();
  });

  it('"Abrir o risco →" leva ao risco da mitigação', async () => {
    const abrirRisco = vi.fn();
    const modal = await abrirMitigacao(abrirRisco);
    fireEvent.click(within(modal).getByRole('button', { name: 'Abrir o risco →' }));
    expect(abrirRisco).toHaveBeenCalledWith('rc');
  });
});

describe('formulário da tarefa', () => {
  it('chama de Frente o que a lista chama, e avisa que nada foi criado ainda', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: '+ Nova tarefa' }));
    const modal = await screen.findByRole('dialog', { name: 'Nova tarefa' });
    expect(within(modal).getByLabelText('Frente')).toBeTruthy();
    expect(within(modal).queryByLabelText('Tipo')).toBeNull();
    expect(within(modal).getByText('Só é criada quando você confirmar')).toBeTruthy();
  });

  it('o nome abre a edição, com um botão cheio só: o que salva e fecha', async () => {
    await abrir();
    fireEvent.click(lista().getByRole('button', nome('Plano de excessos')));
    const modal = await screen.findByRole('dialog', { name: 'Editar tarefa' });
    expect(within(modal).getByRole('button', { name: 'Salvar e fechar' }).className).toContain('modal-btn-save');
    expect(within(modal).getByRole('button', { name: 'Salvar' }).className).not.toContain('modal-btn-save');
  });
});

describe('Fase 3 — aviso, frente e Escolher 3', () => {
  it('concluir a última mitigação aberta avisa que o risco fica pronto para fechar', async () => {
    await abrir();
    abrirDepois();
    fireEvent.click(lista().getByRole('button', { name: /^Concluir .*Mitigar ruptura$/ }));
    expect(await screen.findByText('Era a última aberta: “Ruptura” fica pronto para fechar na aba Riscos.')).toBeTruthy();
  });

  it('agrupar por frente junta o tipo sem olhar caixa nem acento', async () => {
    servidor = [
      ...servidor,
      tarefa({ id: 'c1', tarefa: 'Cotação A', tipo: 'Compras', dono_id: 'p1', prazo: '2099-01-01' }),
      tarefa({ id: 'c2', tarefa: 'Cotação B', tipo: 'compras', dono_id: 'p2', prazo: '2099-01-01' }),
      tarefa({ id: 'c3', tarefa: 'Cotação C', tipo: 'Compras', dono_id: 'p2', prazo: '2099-01-01' }),
    ];
    await abrir();
    agrupar('frente');
    // Um grupo só, com a grafia da maioria.
    const grupos = lista().getAllByRole('button', { name: /compras/i, expanded: true });
    expect(grupos.map(b => b.textContent)).toEqual(['▾Compras']);
    expect(lista().getByRole('group', { name: 'Sem frente' })).toBeTruthy();
  });

  it('acima do limite, "Escolher 3" mantém três no Agora e passa o resto para Próximo', async () => {
    servidor = [
      ...servidor,
      ...['x1', 'x2', 'x3', 'x4', 'x5'].map(id => tarefa({ id, tarefa: `Agora ${id}`, dono_id: 'p1', fila: 'agora', prazo: '2099-01-01' })),
    ];
    await abrir();
    // Por fila, a faixa do Agora diz quem passou; o nome leva à escolha.
    fireEvent.click(lista().getByRole('button', { name: 'Escolher as 3 tarefas do Agora de João, que tem 5' }));
    const modal = await screen.findByRole('dialog', { name: 'Agora de João Fernando' });
    const caixas = within(modal).getAllByRole('checkbox') as HTMLInputElement[];
    expect(caixas).toHaveLength(5);
    expect(caixas.filter(c => c.checked)).toHaveLength(3);
    // Com três marcadas, a quarta não se marca: o limite vale no modal também.
    expect(caixas.filter(c => !c.checked).every(c => c.disabled)).toBe(true);
    fireEvent.click(within(modal).getByRole('button', { name: 'Manter 3 e mover 2 para Próximo' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Agora de João Fernando' })).toBeNull());
    const noAgora = servidor.filter(t => t.dono_id === 'p1' && t.fila === 'agora');
    expect(noAgora).toHaveLength(3);
    expect(chamadas.filter(c => c.metodo === 'PATCH').every(c => c.corpo?.fila === 'proximo')).toBe(true);
  });

  it('no limite, sem passar dele, não oferece "Escolher 3"', async () => {
    servidor = [
      ...servidor,
      ...['x1', 'x2', 'x3'].map(id => tarefa({ id, tarefa: `Agora ${id}`, dono_id: 'p1', fila: 'agora', prazo: '2099-01-01' })),
    ];
    await abrir();
    expect(screen.queryByRole('button', { name: /^Escolher as 3/ })).toBeNull();
    agrupar('responsavel');
    expect(lista().getByLabelText('Agora cheio: 3 de 3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Escolher as 3/ })).toBeNull();
  });
});

function diasDaqui(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return hojeISO(d);
}

describe('Minha semana', () => {
  beforeEach(() => {
    servidor = [
      ...servidor,
      tarefa({ id: 's1', tarefa: 'Fechar o S&OP', dono_id: 'p1', fila: 'agora', prazo: '2099-01-01' }),
      tarefa({ id: 's2', tarefa: 'Relatório vencido', dono_id: 'p1', fila: 'depois', prazo: diasDaqui(-2) }),
      tarefa({ id: 's3', tarefa: 'Cotação da semana', dono_id: 'p1', fila: 'proximo', prazo: diasDaqui(3) }),
      tarefa({ id: 's4', tarefa: 'Do Hugo', dono_id: 'p2', fila: 'agora', prazo: diasDaqui(1) }),
    ];
  });

  it('é o padrão de quem tem ficha: só o que é dela, em seções, sem barra de recorte', async () => {
    render(<Aba autor="joao fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    expect(document.querySelector('.page-title em')!.textContent).toBe('1 delas atrasada');
    const tab = lista();
    for (const secao of ['Agora', 'Atrasadas', 'Vence em 7 dias']) {
      expect(tab.getByRole('button', { name: secao, expanded: true })).toBeTruthy();
    }
    expect(tab.queryByText('Do Hugo')).toBeNull();
    // Prazo longe não é da semana, mas não some: vai para o fim, fora da conta.
    expect(within(tab.getByRole('group', { name: 'Mais adiante' })).getByText('Plano de excessos')).toBeTruthy();
    expect(document.querySelector('.page-subtitle')!.textContent).toBe('Fora dela: 1 adiante.');
    expect(screen.queryByRole('group', { name: 'Recorte das tarefas' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Semana' })).getAttribute('aria-pressed')).toBe('true');
  });

  it('"Sem prazo" fecha a semana, fora da conta: abre sozinha se for curta, e depois vale o clique', async () => {
    const semData = (n: number) => Array.from({ length: n }, (_, i) => tarefa({ id: `z${i}`, tarefa: `Sem data ${i}`, dono_id: 'p1' }));
    servidor = [...servidor, ...semData(5)];
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    expect(lista().getAllByRole('group').map(g => g.getAttribute('aria-label')).slice(-2)).toEqual(['Sem prazo', 'Mais adiante']);
    expect(naLista('Sem data 0')).toBeTruthy();
    // Nasce sem data só o que já existe: por ali não se cria.
    expect(lista().queryByRole('button', { name: 'Nova tarefa em Sem prazo' })).toBeNull();
    cleanup();
    servidor = [...servidor, tarefa({ id: 'z5', tarefa: 'Sem data 5', dono_id: 'p1' })];
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    expect(naLista('Sem data 0')).toBeNull();
    fireEvent.click(lista().getByRole('button', { name: 'Sem prazo', expanded: false }));
    expect(naLista('Sem data 0')).toBeTruthy();
    cleanup();
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    expect(naLista('Sem data 0')).toBeTruthy();
  });

  it('a semana de outra pessoa: título, seções, check-in e criação são dela', async () => {
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    servidor = servidor.map(t => (t.id === 's4' ? { ...t, prazo: null } : t));
    fireEvent.click(screen.getByRole('button', { name: 'Nova tarefa em Agora' }));
    expect(screen.getByRole('button', { name: 'Pessoa anterior: não há' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Próxima pessoa: Hugo Braga' }));
    await tituloE('Hugo: 1 na semana');
    expect(naLista('Do Hugo')).toBeTruthy();
    expect(naLista('Fechar o S&OP')).toBeNull();
    // O formulário aberto na semana anterior não passa para esta.
    expect(lista().queryByRole('form')).toBeNull();
    fireEvent.click(lista().getByRole('button', { name: 'Nova tarefa em Agora' }));
    const form = lista().getByRole('form', { name: 'Nova tarefa em Agora' });
    fireEvent.change(within(form).getByLabelText('Título da nova tarefa'), { target: { value: 'Combinado do 1:1' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Hoje' }));
    fireEvent.submit(form);
    await waitFor(() => expect(chamadas.find(c => c.metodo === 'POST')?.corpo).toMatchObject({ fila: 'agora', dono_id: 'p2' }));
  });

  it('o menu mostra o que há com cada pessoa, e a Semana sempre volta a abrir em "Eu"', async () => {
    servidor = servidor.map(t => (t.id === 's4' ? { ...t, prazo: null } : t));
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    fireEvent.click(screen.getByRole('button', { name: 'Semana de: Eu' }));
    const menu = screen.getByRole('menu', { name: 'De quem é a semana' });
    expect(within(menu).getAllByRole('menuitemradio').map(i => i.textContent)).toEqual(['Eu 1 atrasada', 'Hugo Braga 1 sem prazo']);
    expect(document.activeElement).toBe(within(menu).getByRole('menuitemradio', { name: /^Eu/, checked: true }));
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: /^Hugo/ }));
    await tituloE('Hugo: 1 na semana');
    const faixa = screen.getByRole('note');
    expect(faixa.textContent).toContain('faça o check-in com Hugo de 1 tarefa sem prazo fora do Depois.');
    fireEvent.click(within(faixa).getByRole('button', { name: 'Fazer o check-in' }));
    expect(await screen.findByRole('dialog', { name: 'Check-in de Hugo Braga' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    fireEvent.click(screen.getByRole('button', { name: 'Semana' }));
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
  });

  it('no meio da rodada, resolver o excesso de alguém não faz a próxima ser pulada', async () => {
    const mais = [{ id: 'p3', nome: 'Bia Lopes', ativo: true }, { id: 'p4', nome: 'Caio Reis', ativo: true }] as unknown as Pessoa[];
    const pf = { ...PF, portfolio: { ...PF.portfolio, pessoas: [...PESSOAS, ...mais] } } as UsePortfolio;
    servidor = [
      ...servidor.filter(t => t.dono_id !== 'p2'),
      tarefa({ id: 'c1', tarefa: 'Do Caio', dono_id: 'p4', prazo: diasDaqui(-9) }),
      tarefa({ id: 'c2', tarefa: 'Do Caio também', dono_id: 'p4', prazo: diasDaqui(-9) }),
      tarefa({ id: 'b1', tarefa: 'Da Bia', dono_id: 'p3', prazo: diasDaqui(-1) }),
    ];
    render(<Aba autor="João Fernando" pf={pf} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Próxima pessoa: Caio Reis' }));
    expect(screen.getByText('Semana de Caio Reis').getAttribute('role')).toBe('status');
    for (const t of ['Do Caio', 'Do Caio também']) fireEvent.click(lista().getByRole('button', { name: `Concluir tarefa: ${t}` }));
    await tituloE('A semana de Caio está livre');
    expect(screen.getByRole('button', { name: 'Próxima pessoa: Bia Lopes' })).toBeTruthy();
  });

  it('"Mais adiante" não se fecha sozinha quando cresce durante o uso', async () => {
    servidor = [
      ...servidor,
      ...Array.from({ length: 4 }, (_, i) => tarefa({ id: `m${i}`, tarefa: `Longe ${i}`, dono_id: 'p1', prazo: '2099-01-01' })),
      tarefa({ id: 'z0', tarefa: 'Sem data', dono_id: 'p1' }),
    ];
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    expect(naLista('Longe 0')).toBeTruthy();
    servidor = servidor.map(t => (t.id === 'z0' ? { ...t, prazo: '2099-01-01' } : t));
    fireEvent.focus(window);
    await waitFor(() => expect(document.querySelector('.page-subtitle')!.textContent).toBe('Fora dela: 6 adiante.'));
    expect(naLista('Longe 0')).toBeTruthy();
  });

  it('sem ficha não há Semana: abre na Lista e nem oferece', async () => {
    await abrir();
    expect(screen.queryByRole('button', { name: 'Semana' })).toBeNull();
  });

  it('quem tinha escolhido Quadro na v1 continua no Quadro', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    localStorage.setItem('riskMatrix.tasks.view.v1', '"kanban"');
    render(<Aba autor="João Fernando" />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Quadro' }).getAttribute('aria-pressed')).toBe('true'));
  });

  it('"lista" na v1 não conta como escolha: quem tem ficha abre na Semana', async () => {
    localStorage.setItem('riskMatrix.tasks.view.v1', '"lista"');
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
  });

  it('Planilha: a escolha fica gravada e a grade abre com as tarefas', async () => {
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    fireEvent.click(screen.getByRole('button', { name: 'Planilha' }));
    expect(localStorage.getItem('riskMatrix.tasks.view.v2')).toBe('"planilha"');
    const grade = await screen.findByRole('grid', { name: 'Tarefas em planilha' });
    expect(within(grade).getByText('Plano de excessos')).toBeTruthy();
    // Agrupar não existe na planilha: ela é plana.
    expect(screen.queryByRole('combobox', { name: 'Agrupar a lista' })).toBeNull();
  });

  it('quem escolhe Lista fica na Lista', async () => {
    render(<Aba autor="João Fernando" />);
    await tituloE('3 tarefas na sua semana, 1 delas atrasada');
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(localStorage.getItem('riskMatrix.tasks.view.v2')).toBe('"lista"');
    cleanup();
    render(<Aba autor="João Fernando" />);
    await screen.findByRole('button', nome('Plano de excessos'));
    expect(screen.getByRole('button', { name: 'Lista' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('cria no Agora da semana com o dono e a fila da seção', async () => {
    servidor = servidor.filter(t => t.id !== 's1');
    render(<Aba autor="João Fernando" />);
    await waitFor(() => expect(titulo()).toMatch(/sua semana/i));
    fireEvent.click(lista().getByRole('button', { name: 'Nova tarefa em Agora' }));
    const form = lista().getByRole('form', { name: 'Nova tarefa em Agora' });
    fireEvent.change(within(form).getByLabelText('Título da nova tarefa'), { target: { value: 'Ligar para o fornecedor' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Hoje' }));
    fireEvent.submit(form);
    await waitFor(() => expect(chamadas.some(c => c.metodo === 'POST')).toBe(true));
    expect(chamadas.find(c => c.metodo === 'POST')?.corpo).toMatchObject({
      tarefa: 'Ligar para o fornecedor', fila: 'agora', dono_id: 'p1', prazo: hojeISO(),
    });
  });
});

describe('criação em linha', () => {
  it('no grupo da fila: título, prazo por atalho, dono escolhido e Enter', async () => {
    await abrir();
    fireEvent.click(lista().getByRole('button', { name: 'Nova tarefa em Próximo' }));
    const form = lista().getByRole('form', { name: 'Nova tarefa em Próximo' });
    fireEvent.change(within(form).getByLabelText('Título da nova tarefa'), { target: { value: 'Revisar parâmetros' } });
    fireEvent.click(within(form).getByRole('button', { name: '+7 dias' }));
    fireEvent.change(within(form).getByRole('combobox', { name: 'Dono' }), { target: { value: 'p2' } });
    fireEvent.submit(form);
    await waitFor(() => expect(chamadas.some(c => c.metodo === 'POST')).toBe(true));
    expect(chamadas.find(c => c.metodo === 'POST')?.corpo).toMatchObject({
      tarefa: 'Revisar parâmetros', fila: 'proximo', dono_id: 'p2', prazo: diasDaqui(7),
    });
    // Fica aberto, com o título limpo, para a próxima.
    await waitFor(() => expect((within(form).getByLabelText('Título da nova tarefa') as HTMLInputElement).value).toBe(''));
  });

  it('sem prazo não cria: diz o que falta', async () => {
    await abrir();
    fireEvent.click(lista().getByRole('button', { name: 'Nova tarefa em Próximo' }));
    const form = lista().getByRole('form', { name: 'Nova tarefa em Próximo' });
    fireEvent.change(within(form).getByLabelText('Título da nova tarefa'), { target: { value: 'Sem data' } });
    fireEvent.submit(form);
    expect(within(form).getByRole('alert').textContent).toBe('Escolha o prazo.');
    expect(chamadas.some(c => c.metodo === 'POST')).toBe(false);
  });

  it('o grupo Sem dono não oferece criação', async () => {
    await abrir();
    agrupar('responsavel');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir todos' }));
    expect(lista().getByRole('button', { name: 'Nova tarefa em João Fernando' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nova tarefa em Sem dono' })).toBeNull();
  });
});

describe('Lista por responsável', () => {
  it('abre com todos recolhidos, e quem se abriu continua aberto na sessão', async () => {
    await abrir();
    agrupar('responsavel');
    expect(lista().getByRole('button', { name: 'João Fernando', expanded: false })).toBeTruthy();
    expect(naLista('Plano de excessos')).toBeNull();
    fireEvent.click(lista().getByRole('button', { name: 'João Fernando' }));
    expect(naLista('Plano de excessos')).toBeTruthy();
    // Voltar à fila não herda o recolhido das pessoas.
    agrupar('fila');
    expect(naLista('Plano de excessos')).toBeTruthy();
    agrupar('responsavel');
    expect(naLista('Plano de excessos')).toBeTruthy();
  });

  it('"Ver semana" leva à semana da pessoa sem trocar a vista preferida', async () => {
    servidor = [...servidor, tarefa({ id: 'h', tarefa: 'Do Hugo', dono_id: 'p2', prazo: diasDaqui(-2) })];
    localStorage.setItem('riskMatrix.tasks.view.v2', '"lista"');
    render(<Aba autor="João Fernando" />);
    await screen.findByRole('button', nome('Plano de excessos'));
    agrupar('responsavel');
    fireEvent.click(lista().getByRole('button', { name: 'Ver a semana de Hugo Braga' }));
    expect(document.querySelector('h1')!.textContent).toContain('Hugo');
    expect(naLista('Do Hugo')).toBeTruthy();
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Semana de: Hugo Braga');
    expect(localStorage.getItem('riskMatrix.tasks.view.v2')).toBe('"lista"');
  });
});

describe('check-in de prazo e tempo parado', () => {
  it('na semana: uma por vez, +1 semana grava o prazo e o fim resume', async () => {
    servidor = [
      ...servidor,
      tarefa({ id: 's2', tarefa: 'Relatório vencido', dono_id: 'p1', fila: 'depois', prazo: diasDaqui(-5) }),
      tarefa({ id: 's5', tarefa: 'Sem data ainda', dono_id: 'p1', fila: 'proximo', prazo: null }),
    ];
    render(<Aba autor="João Fernando" />);
    const faixa = await screen.findByRole('note');
    expect(faixa.textContent).toContain('1 tarefa atrasada e 1 sem prazo');
    fireEvent.click(within(faixa).getByRole('button', { name: 'Fazer o check-in' }));
    const modal = await screen.findByRole('dialog', { name: 'Check-in de João Fernando' });
    expect(within(modal).getByText('Relatório vencido')).toBeTruthy();
    expect(within(modal).getByText('venceu há 5 dias')).toBeTruthy();
    fireEvent.click(within(modal).getByRole('button', { name: /^\+1 semana/ }));
    await waitFor(() => expect(servidor.find(t => t.id === 's2')?.prazo).toBe(diasDaqui(7)));
    expect(await within(modal).findByText('Sem data ainda')).toBeTruthy();
    fireEvent.click(within(modal).getByRole('button', { name: 'Manter como está' }));
    expect(await within(modal).findByText('1 replanejada, 1 mantida.')).toBeTruthy();
    expect(localStorage.getItem('riskMatrix.tasks.checkin.v1')).toContain('p1');
  });

  it('na Lista por responsável, o grupo da pessoa oferece o check-in com a contagem', async () => {
    servidor = [
      ...servidor,
      tarefa({ id: 's5', tarefa: 'Sem data', dono_id: 'p2', fila: 'proximo', prazo: null }),
      // Depois não tem compromisso de data: não entra na conta.
      tarefa({ id: 's6', tarefa: 'Sem data no Depois', dono_id: 'p2', fila: 'depois', prazo: null }),
    ];
    await abrir();
    agrupar('responsavel');
    expect(lista().getByRole('button', { name: 'Check-in de prazo de Hugo Braga: 1 tarefa' })).toBeTruthy();
  });

  it('parada no Agora há mais de uma semana mostra há quantos dias', async () => {
    const velho = new Date(Date.now() - 12 * 86_400_000).toISOString();
    servidor = [...servidor, tarefa({ id: 'pa', tarefa: 'Parada', dono_id: 'p1', fila: 'agora', prazo: '2099-01-01', fila_desde: velho })];
    await abrir();
    expect(lista().getByText('há 12 dias no Agora')).toBeTruthy();
  });
});

describe('seleção múltipla', () => {
  const marcar = (titulo: string, shiftKey = false) =>
    fireEvent.click(lista().getByRole('checkbox', { name: `Marcar tarefa: ${titulo}` }), { shiftKey });

  async function selecionando() {
    servidor = [
      ...servidor,
      tarefa({ id: 'c', tarefa: 'Inventário', dono_id: 'p2', fila: 'depois', prazo: '2099-01-01' }),
    ];
    await abrir();
    abrirDepois();
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar' }));
    return screen.getByRole('region', { name: 'Ações nas tarefas marcadas' });
  }

  it('marca, move de fila num pedido só e diz o que mudou', async () => {
    const barra = await selecionando();
    marcar('Plano de excessos');
    marcar('Inventário');
    expect(within(barra).getByText('2')).toBeTruthy();
    fireEvent.change(within(barra).getByRole('combobox', { name: 'Mover as marcadas para a fila' }), { target: { value: 'depois' } });
    expect(await within(barra).findByText('2 tarefas movidas para Depois')).toBeTruthy();
    const lote = chamadas.filter(c => c.url.endsWith('/tasks/lote'));
    expect(lote).toHaveLength(1);
    expect(lote[0].corpo).toMatchObject({ acao: { fila: 'depois' }, itens: [{ id: 'a', version: 1 }, { id: 'c', version: 1 }] });
    expect(servidor.find(t => t.id === 'a')?.fila).toBe('depois');
    expect(chamadas.some(c => c.metodo === 'PATCH')).toBe(false);
    // Depois do lote, nada fica marcado.
    expect((lista().getByRole('checkbox', { name: 'Marcar tarefa: Inventário' }) as HTMLInputElement).checked).toBe(false);
  });

  it('Agora sem dono vem desabilitado com o motivo', async () => {
    const barra = await selecionando();
    marcar('Mitigar ruptura');
    const agora = within(barra).getByRole('option', { name: /^Agora/ }) as HTMLOptionElement;
    expect(agora.disabled).toBe(true);
    expect(agora.textContent).toContain('1 marcada sem dono');
  });

  it('a recusa do servidor aparece na barra e nada muda', async () => {
    const barra = await selecionando();
    recusarLote = 'O Agora de Hugo Braga ficaria com 4 de 3. Nada foi salvo.';
    marcar('Inventário');
    fireEvent.change(within(barra).getByRole('combobox', { name: 'Mover as marcadas para a fila' }), { target: { value: 'agora' } });
    expect((await within(barra).findByRole('alert')).textContent).toContain('ficaria com 4 de 3');
    expect(servidor.find(t => t.id === 'c')?.fila).toBe('depois');
    expect((lista().getByRole('checkbox', { name: 'Marcar tarefa: Inventário' }) as HTMLInputElement).checked).toBe(true);
  });

  it('concluir pede confirmação e avisa quando há mitigação', async () => {
    const barra = await selecionando();
    marcar('Mitigar ruptura');
    fireEvent.click(within(barra).getByRole('button', { name: 'Concluir' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Concluir 1 tarefa?' });
    expect(within(dialogo).getByText(/mitigação de risco/)).toBeTruthy();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Concluir 1' }));
    await waitFor(() => expect(servidor.find(t => t.id === 'b')?.status).toBe('Concluída'));
  });

  it('Shift marca o intervalo, o clique na linha marca em vez de abrir, e Esc sai', async () => {
    await selecionando();
    const ordem = lista().getAllByRole('checkbox').map(c => c.getAttribute('aria-label'));
    marcar(ordem[0]!.replace('Marcar tarefa: ', ''));
    marcar(ordem[2]!.replace('Marcar tarefa: ', ''), true);
    expect(lista().getAllByRole('checkbox').every(c => (c as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(naLista('Inventário')!.closest('.rol-linha')!.querySelector('.tf-prazo')!);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Ações nas tarefas marcadas' })).toBeNull();
    expect(lista().queryAllByRole('checkbox')).toHaveLength(0);
  });
});

describe('quem aguarda e origem', () => {
  it('a linha diz quem aguarda', async () => {
    servidor = [...servidor, tarefa({ id: 'w', tarefa: 'Planilha de volumes', dono_id: 'p1', prazo: '2099-01-01', quem_aguarda: 'Graziela' })];
    await abrir();
    abrirDepois();
    expect(lista().getByTitle('Quem aguarda: Graziela')).toBeTruthy();
  });

  it('Observações com rótulo: prévia por tarefa e preenchimento só depois de confirmar', async () => {
    const obs = 'Urgência: Alta; Quem aguarda: V360; Origem: Grupo Alta; resto';
    servidor = [...servidor, tarefa({ id: 'o', tarefa: 'Lead time no Cosmos', dono_id: 'p1', prazo: '2099-01-01', obs })];
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Preencher a partir das Observações · 1' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Preencher a partir das Observações' });
    expect(within(dialogo).getByText('Lead time no Cosmos')).toBeTruthy();
    expect(within(dialogo).getByText('V360')).toBeTruthy();
    expect(within(dialogo).getByText('Grupo Alta')).toBeTruthy();
    expect(chamadas.some(c => c.url.endsWith('/converter-obs'))).toBe(false);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Preencher 1 tarefa' }));
    expect(await within(dialogo).findByText(/1 tarefa preenchida/)).toBeTruthy();
    expect(chamadas.find(c => c.url.endsWith('/converter-obs'))?.corpo).toMatchObject({ itens: [{ id: 'o', version: 1 }] });
    expect(servidor.find(t => t.id === 'o')?.obs).toBe(obs);
  });
});
