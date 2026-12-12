// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredRiskRecord, StoredTask } from '../../types';
import { buildTaskRows } from '../../lib/taskRows';
import { SEM_DONO, opcoesDeDono } from '../../lib/agrupamentoDono';
import { TarefasKanban } from './TarefasKanban';

beforeAll(() => {
  // O quadro mede a própria posição; jsdom não tem ResizeObserver.
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
});
afterEach(cleanup);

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

function montar(groupBy: 'responsavel' | 'fila' | 'status' = 'responsavel', rows = ROWS) {
  const onMove = vi.fn();
  const onStatus = vi.fn();
  const onFila = vi.fn();
  const onDono = vi.fn();
  render(
    <TarefasKanban
      rows={rows}
      groupBy={groupBy}
      onMove={onMove}
      onOpen={() => {}}
      onToggleConcluida={() => {}}
      onAdd={() => {}}
      onDraggingChange={() => {}}
      pessoas={PESSOAS}
      opcoesDono={opcoesDeDono(rows, PESSOAS)}
      onStatus={onStatus}
      onFila={onFila}
      onDono={onDono}
      todas={rows}
    />,
  );
  return { onMove, onStatus, onFila, onDono };
}

const colunas = () => screen.getAllByRole('region').map(r => r.getAttribute('aria-label'));

it('uma coluna por pessoa com tarefa, atrasadas primeiro e "Sem dono" no fim', () => {
  montar();
  expect(colunas()).toEqual([
    'Hugo Braga: 1 tarefa',
    'João Fernando: 1 tarefa',
    'Sem dono: 1 tarefa',
  ]);
  // Com as vagas do Agora ao lado: o quadro por pessoa diz quem ainda cabe no Agora.
  expect(screen.getByText('1 atrasada · Agora 0 de 3')).toBeTruthy();
});

it('o menu ⋯ passa para qualquer pessoa do cadastro, inclusive quem não tem coluna', () => {
  const { onMove } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }));
  const menu = screen.getByRole('menu', { name: 'Passar para' });
  // Derylson não tem tarefa e por isso não tem coluna — mas recebe pelo menu.
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Derylson' }));
  expect(onMove).toHaveBeenCalledWith(0, 'p3');
});

it('a pessoa de agora fica desabilitada no menu, e "Sem dono" é destino', () => {
  const { onMove } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Mover tarefa: Plano de excessos' }));
  const menu = screen.getByRole('menu');
  expect((within(menu).getByRole('menuitem', { name: 'João Fernando' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Sem dono' }));
  expect(onMove).toHaveBeenCalledWith(0, SEM_DONO);
});

it('o status muda pelo menu, já que o arraste agora troca o dono', () => {
  const { onStatus, onMove } = montar();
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
