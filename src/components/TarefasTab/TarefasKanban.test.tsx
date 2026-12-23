// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredRiskRecord, StoredTask } from '../../types';
import { buildTaskRows } from '../../lib/taskRows';
import { SEM_DONO, opcoesDeDono } from '../../lib/agrupamentoDono';
import { acimaDoLimite } from '../../lib/filaTarefas';
import type { KanbanGroupBy } from '../../lib/uiPrefs';
import { EscolherAgoraContext } from './escolherAgora';
import { TarefasKanban } from './TarefasKanban';

beforeAll(() => {
  // O quadro mede a própria posição; jsdom não tem ResizeObserver.
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(() => { cleanup(); sessionStorage.clear(); });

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
  { id: 'p3', nome: 'Derylson', ativo: true },
] as unknown as Pessoa[];

const ROWS = buildTaskRows([
  tarefa({ id: 'a', tarefa: 'Plano de excessos', dono_id: 'p1' }),
  tarefa({ id: 'b', tarefa: 'Calendarização', dono_id: 'p2', prazo: '2026-01-01' }),
  tarefa({ id: 'c', tarefa: 'Ruptura CD10', dono_id: null }),
], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });

function montar(groupBy: KanbanGroupBy = 'responsavel', rows = ROWS, recortada = false) {
  const onMove = vi.fn();
  const onStatus = vi.fn();
  const onFila = vi.fn();
  const onDono = vi.fn();
  const onAdd = vi.fn();
  const onEscolher = vi.fn();
  const onToggleConcluida = vi.fn();
  render(
    <TarefasKanban
      rows={rows}
      groupBy={groupBy}
      onMove={onMove}
      onOpen={() => {}}
      onToggleConcluida={onToggleConcluida}
      onAdd={onAdd}
      onDraggingChange={() => {}}
      pessoas={PESSOAS}
      opcoesDono={opcoesDeDono(rows, PESSOAS)}
      onStatus={onStatus}
      onFila={onFila}
      onDono={onDono}
      todas={rows}
      excesso={acimaDoLimite(rows.map(r => r.task), PESSOAS)}
      recortada={recortada}
    />,
    { wrapper: ({ children }) => <EscolherAgoraContext.Provider value={onEscolher}>{children}</EscolherAgoraContext.Provider> },
  );
  return { onMove, onStatus, onFila, onDono, onAdd, onEscolher, onToggleConcluida };
}

const colunas = () => screen.getAllByRole('region').map(r => r.getAttribute('aria-label'));
const coluna = (nome: string) => screen.getByRole('region', { name: new RegExp(`^${nome}:`) });
const cartao = (nome: string) => screen.getByRole('button', { name: `Tarefa: ${nome}` });

it('uma coluna por pessoa com tarefa, atrasadas primeiro e "Sem dono" no fim', () => {
  montar();
  expect(colunas()).toEqual([
    'Hugo Braga: 1 tarefa',
    'João Fernando: 1 tarefa',
    'Sem dono: 1 tarefa',
  ]);
  // Com as vagas do Agora ao lado: o quadro por pessoa diz quem ainda cabe no Agora.
  const hugo = coluna('Hugo Braga');
  expect(within(hugo).getByText('1 atrasada').getAttribute('data-alerta')).toBe('true');
  expect(within(hugo).getByRole('group', { name: 'Agora de Hugo Braga' }).textContent).toBe('Agora0 de 3');
});

const abrirDepois = (nome: string) =>
  fireEvent.click(within(coluna(nome)).getByRole('button', { name: 'Depois', expanded: false }));

it('a fila divide a coluna da pessoa, com o Depois recolhido; "Sem dono" abre tudo', () => {
  montar();
  expect(screen.queryByRole('button', { name: 'Tarefa: Plano de excessos' })).toBeNull();
  expect(cartao('Ruptura CD10')).toBeTruthy();
  expect(within(coluna('Sem dono')).queryByRole('group', { name: /^Agora/ })).toBeNull();
  abrirDepois('João Fernando');
  expect(cartao('Plano de excessos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Tarefa: Calendarização' })).toBeNull();
});

it('com um recorte ligado nenhuma faixa recolhe', () => {
  montar('responsavel', ROWS, true);
  expect(cartao('Plano de excessos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Depois' })).toBeNull();
});

it('o menu ⋯ passa para qualquer pessoa do cadastro, inclusive quem não tem coluna', () => {
  const { onMove } = montar();
  abrirDepois('João Fernando');
  fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }));
  const menu = screen.getByRole('menu', { name: 'Passar para' });
  // Derylson não tem tarefa e por isso não tem coluna — mas recebe pelo menu.
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Derylson' }));
  expect(onMove).toHaveBeenCalledWith(0, 'p3');
});

it('a pessoa de agora fica desabilitada no menu, e "Sem dono" é destino', () => {
  const { onMove } = montar();
  abrirDepois('João Fernando');
  fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }));
  const menu = screen.getByRole('menu');
  expect((within(menu).getByRole('menuitem', { name: 'João Fernando' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Sem dono' }));
  expect(onMove).toHaveBeenCalledWith(0, SEM_DONO);
});

it('o status muda pelo menu, já que o arraste agora troca o dono', () => {
  const { onStatus, onMove } = montar();
  abrirDepois('Hugo Braga');
  fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Calendarização' }));
  const menu = screen.getByRole('menu');
  expect(within(menu).getByText('Mudar status')).toBeTruthy();
  expect((within(menu).getByRole('menuitem', { name: 'A fazer' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Em andamento' }));
  expect(onStatus).toHaveBeenCalledWith(1, 'Em andamento');
  expect(onMove).not.toHaveBeenCalled();
});


const RISCO_CRITICO = { id: 'rc', risco: 'Ruptura', probab: 4, impact: 4 } as unknown as StoredRiskRecord;

const ROWS_FILA = buildTaskRows([
  tarefa({ id: 'a', tarefa: 'Plano de excessos', dono_id: 'p1', fila: 'agora' }),
  tarefa({ id: 'b', tarefa: 'Calendarização', dono_id: 'p2', fila: 'proximo', prazo: '2026-11-01' }),
  tarefa({ id: 'c', tarefa: 'Ruptura CD10', dono_id: null, fila: 'proximo', risco_id: 'rc' }),
  tarefa({ id: 'd', tarefa: 'Mais tarde', dono_id: 'p1', fila: 'depois' }),
], { riscos: [RISCO_CRITICO], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });

describe('Quadro por fila', () => {
  it('três colunas fixas, Agora · Próximo · Depois, com o que cada uma tem', () => {
    montar('fila', ROWS_FILA);
    expect(colunas()).toEqual(['Agora: 1 tarefa', 'Próximo: 2 tarefas', 'Depois: 1 tarefa']);
    expect(screen.getByText('1 atrasada')).toBeTruthy();
  });

  it('as três colunas existem mesmo vazias, e dizem o que o drop faz', () => {
    montar('fila', ROWS_FILA.filter(r => r.fila === 'depois'));
    expect(colunas()).toEqual(['Agora: 0 tarefas', 'Próximo: 0 tarefas', 'Depois: 1 tarefa']);
    expect(screen.getAllByText('Solte aqui para mover para Agora')).toHaveLength(1);
  });

  it('dentro da coluna, o que tem sinal vem primeiro', () => {
    montar('fila', ROWS_FILA);
    const proximo = screen.getByRole('region', { name: /^Próximo/ });
    const cartoes = within(proximo).getAllByRole('button', { name: /^Tarefa:/ }).map(c => c.getAttribute('aria-label'));
    expect(cartoes).toEqual(['Tarefa: Calendarização', 'Tarefa: Ruptura CD10']);
  });

  it('o menu ⋯ lista as colunas como destino, com a tecla de cada uma', () => {
    const { onMove } = montar('fila', ROWS_FILA);
    fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }));
    const menu = screen.getByRole('menu', { name: 'Mover para' });
    expect((within(menu).getByRole('menuitem', { name: 'Agora' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Depois' }));
    expect(onMove).toHaveBeenCalledWith(0, 'depois');
  });

  it('no card focado, as teclas 1, 2 e 3 movem para Agora, Próximo e Depois', () => {
    const { onFila } = montar('fila', ROWS_FILA);
    const card = screen.getByRole('button', { name: 'Tarefa: Mais tarde' });
    fireEvent.keyDown(card, { key: '1' });
    expect(onFila).toHaveBeenCalledWith(3, 'agora');
    fireEvent.keyDown(card, { key: '2' });
    expect(onFila).toHaveBeenLastCalledWith(3, 'proximo');
    // Já está no Depois: apertar 3 não faz nada.
    fireEvent.keyDown(card, { key: '3' });
    expect(onFila).toHaveBeenCalledTimes(2);
  });

  it('a tecla só vale com o foco no card — dentro do menu ou de um controle ela é do controle', () => {
    const { onFila } = montar('fila', ROWS_FILA);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }), { key: '2' });
    expect(onFila).not.toHaveBeenCalled();
  });

  it('o tooltip do card documenta as teclas', () => {
    montar('fila', ROWS_FILA);
    expect(screen.getByRole('button', { name: 'Tarefa: Mais tarde' }).getAttribute('title'))
      .toBe('Teclas 1 = Agora · 2 = Próximo · 3 = Depois');
  });

  it('tarefa encerrada não responde às teclas', () => {
    const rows = buildTaskRows(
      [tarefa({ id: 'z', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' })],
      { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' },
    );
    const { onFila } = montar('fila', rows);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Tarefa: Feita' }), { key: '1' });
    expect(onFila).not.toHaveBeenCalled();
  });

  it('sem dono: o card oferece "Declarar dono"', () => {
    const { onDono } = montar('fila', ROWS_FILA);
    fireEvent.change(screen.getByRole('combobox', { name: 'Declarar dono de: Ruptura CD10' }), { target: { value: 'p3' } });
    expect(onDono).toHaveBeenCalledWith(2, 'p3');
  });

  it('o card traz o chip de risco crítico', () => {
    montar('fila', ROWS_FILA);
    const card = screen.getByRole('button', { name: 'Tarefa: Ruptura CD10' });
    expect(within(card).getByText('risco crítico')).toBeTruthy();
  });
});

describe('menu ⋯ fora do agrupamento por fila', () => {
  it('ganha "Mover para a fila" com Agora, Próximo e Depois', () => {
    const { onFila } = montar('status', ROWS_FILA);
    fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Mover para a fila')).toBeTruthy();
    expect((within(menu).getByRole('menuitem', { name: 'Agora' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Próximo' }));
    expect(onFila).toHaveBeenCalledWith(0, 'proximo');
  });

  it('o card mostra a faixa em que está, já que a coluna é outra', () => {
    montar('status', ROWS_FILA);
    const card = screen.getByRole('button', { name: 'Tarefa: Plano de excessos' });
    expect(within(card).getByText('Agora')).toBeTruthy();
  });
});

const CHEIO = buildTaskRows(
  ['a', 'b', 'c', 'd'].map(id => tarefa({ id, tarefa: `Do Hugo ${id}`, dono_id: 'p2', fila: 'agora' }))
    .concat(tarefa({ id: 'e', tarefa: 'Do João', dono_id: 'p1', fila: 'agora' })),
  { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' },
);

describe('cabeçalho da coluna', () => {
  it('"+ Nova" cria ali mesmo, e não aparece em Encerradas', () => {
    const rows = buildTaskRows(
      [tarefa({ id: 'z', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' })],
      { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' },
    );
    const { onAdd } = montar('fila', rows);
    fireEvent.click(screen.getByRole('button', { name: 'Nova tarefa em Próximo' }));
    expect(onAdd).toHaveBeenCalledWith('proximo');
    expect(screen.queryByRole('button', { name: 'Nova tarefa em Encerradas' })).toBeNull();
  });

  it('por fila, o Agora diz quem passou do limite e leva a escolher as 3', () => {
    const { onEscolher } = montar('fila', CHEIO);
    // O nome curto: só há um Hugo no cadastro.
    fireEvent.click(within(coluna('Agora')).getByRole('button', { name: 'Escolher as 3 tarefas do Agora de Hugo, que tem 4' }));
    expect(onEscolher).toHaveBeenCalledWith('p2');
    // Quem está dentro do limite não é cobrado.
    expect(within(coluna('Agora')).queryByRole('button', { name: /^Escolher .* João/ })).toBeNull();
    expect(within(coluna('Próximo')).queryByText(/acima/)).toBeNull();
  });

  it('por responsável, as vagas viram o link de escolher só para quem passou', () => {
    const { onEscolher } = montar('responsavel', CHEIO);
    fireEvent.click(within(coluna('Hugo Braga')).getByRole('button', { name: 'Escolher as 3 tarefas do Agora de Hugo Braga, que tem 4' }));
    expect(onEscolher).toHaveBeenCalledWith('p2');
    expect(within(coluna('João Fernando')).getByRole('group', { name: 'Agora de João Fernando' }).textContent).toContain('1 de 3');
    expect(within(coluna('João Fernando')).queryByRole('button', { name: /^Escolher/ })).toBeNull();
  });
});

describe('card', () => {
  const CARDS = buildTaskRows([
    tarefa({ id: 'a', tarefa: 'Alfa', tipo: 'Dados', dono_id: 'p1', fila: 'proximo', status: 'Em andamento', prazo: '2026-11-01' }),
    tarefa({ id: 'b', tarefa: 'Beta', tipo: 'Dados', dono_id: 'p1', fila: 'proximo', prazo: '2027-02-10' }),
  ], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });

  it('o estado é o botão de concluir, e a palavra só aparece fora do padrão', () => {
    const { onToggleConcluida } = montar('fila', CARDS);
    expect(within(cartao('Alfa')).getByRole('button', { name: 'Concluir tarefa: Alfa' }).getAttribute('data-estado')).toBe('atrasada');
    expect(within(cartao('Alfa')).getAllByText('Em andamento').some(e => !e.classList.contains('sr-only'))).toBe(true);
    expect(within(cartao('Beta')).getAllByText('A fazer').every(e => e.classList.contains('sr-only'))).toBe(true);
    fireEvent.click(within(cartao('Beta')).getByRole('button', { name: 'Concluir tarefa: Beta' }));
    expect(onToggleConcluida).toHaveBeenCalledWith(1);
  });

  it('a data diz há quanto venceu, e leva o ano quando não é o de agora', () => {
    vi.useFakeTimers({ now: new Date('2026-11-23T12:00:00') });
    try {
      montar('fila', CARDS);
      expect(within(cartao('Alfa')).getByText('01/11 · venceu há 22 dias').getAttribute('data-alerta')).toBe('true');
      expect(within(cartao('Beta')).getByText('10/02/27')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('não repete o que a coluna já diz', () => {
    const textos = (por: KanbanGroupBy) => {
      montar(por, CARDS);
      const card = cartao('Alfa');
      const visivel = (t: string) => within(card).queryAllByText(t).some(e => !e.classList.contains('sr-only'));
      const r = { dono: visivel('João Fernando'), fila: visivel('Próximo'), frente: visivel('Dados'), status: visivel('Em andamento') };
      cleanup();
      return r;
    };
    expect(textos('fila')).toEqual({ dono: true, fila: false, frente: true, status: true });
    expect(textos('responsavel')).toEqual({ dono: false, fila: false, frente: true, status: true });
    expect(textos('frente')).toEqual({ dono: true, fila: true, frente: false, status: true });
    expect(textos('status')).toEqual({ dono: true, fila: true, frente: true, status: false });
  });

  it('por responsável, a coluna "Sem dono" também oferece declarar', () => {
    const { onDono } = montar();
    fireEvent.change(within(coluna('Sem dono')).getByRole('combobox', { name: 'Declarar dono de: Ruptura CD10' }), { target: { value: 'p3' } });
    expect(onDono).toHaveBeenCalledWith(2, 'p3');
  });

  it('diz há quanto tempo está parada: só os dias quando a coluna é a fila, com o nome dela no resto', () => {
    const paradas = buildTaskRows(
      [tarefa({ id: 'a', tarefa: 'Parada', dono_id: 'p1', fila: 'agora', fila_desde: new Date(Date.now() - 12 * 86_400_000).toISOString() })],
      { riscos: [], iniciativas: [], pessoas: PESSOAS },
    );
    montar('fila', paradas);
    expect(within(cartao('Parada')).getByText('há 12 dias')).toBeTruthy();
    expect(within(cartao('Parada')).queryByText(/no Agora/)).toBeNull();
    cleanup();
    montar('status', paradas);
    expect(within(cartao('Parada')).getByText('há 12 dias no Agora')).toBeTruthy();
    expect(within(cartao('Parada')).queryByText('Agora')).toBeNull();
  });
});
