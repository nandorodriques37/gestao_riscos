// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredTask } from '../../types';
import { opcoesDeDono } from '../../lib/agrupamentoDono';
import { buildTaskRows } from '../../lib/taskRows';
import { BarraTarefas, type BarraTarefasProps } from './BarraTarefas';

beforeEach(() => sessionStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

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

const BASE = buildTaskRows([
  tarefa({ id: 'a', dono_id: 'p1', prazo: '2099-01-01' }),
  tarefa({ id: 'b', dono_id: 'p2', prazo: '2026-01-01' }),
  tarefa({ id: 'c' }),
  tarefa({ id: 'd', dono_id: 'p1', status: 'Concluída' }),
], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });

const nada = () => {};

function montar(p: Partial<BarraTarefasProps> = {}) {
  render(
    <BarraTarefas
      view="lista" base={BASE} autorId="p1"
      pilula="abertas" onPilula={nada} busca="" onBusca={nada}
      pessoas={[]} opcoesPessoas={opcoesDeDono(BASE, PESSOAS)} onPessoas={nada}
      frente="Todos" frentes={['Apps', 'Compras']} onFrente={nada}
      origem="todas" onOrigem={nada} density="comfortable" onDensity={nada}
      porLista="fila" onPorLista={nada} porQuadro="fila" onPorQuadro={nada}
      contagem="3 de 4" selecionando={false} onSelecionar={nada} onLimpar={nada}
      {...p}
    />,
  );
}

const pilulas = () => within(screen.getByRole('group', { name: 'Recorte das tarefas' })).getAllByRole('button');
const abrirFiltros = () => fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));

describe('barra de Tarefas', () => {
  it('uma pílula por pergunta, com o número de linhas que ela abre', () => {
    const onPilula = vi.fn();
    montar({ onPilula });
    expect(pilulas().map(b => b.textContent)).toEqual([
      'Abertas3', 'Atrasadas1', 'Sem dono1', 'Sem prazo1', 'Minhas1', 'Encerradas1', 'Todas4',
    ]);
    fireEvent.click(screen.getByRole('button', { name: /^Sem dono/ }));
    expect(onPilula).toHaveBeenCalledWith('semDono');
  });

  it('quem usa o app sem ficha não tem "Minhas"', () => {
    montar({ autorId: null });
    expect(pilulas().map(b => b.textContent)).not.toContain('Minhas1');
  });

  it('pessoas, frente, origem e altura das linhas ficam atrás de "Filtros", que diz quantos valem', () => {
    const onFrente = vi.fn();
    const onOrigem = vi.fn();
    const onLimpar = vi.fn();
    montar({ frente: 'Apps', pessoas: ['p2'], onFrente, onOrigem, onLimpar });
    expect(screen.queryByRole('combobox', { name: 'Frente' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros · 2' })).toBeTruthy();
    abrirFiltros();
    expect(screen.getByRole('button', { name: /^Pessoas/ })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Frente' }), { target: { value: 'Compras' } });
    expect(onFrente).toHaveBeenCalledWith('Compras');
    fireEvent.change(screen.getByRole('combobox', { name: 'Origem' }), { target: { value: 'risco' } });
    expect(onOrigem).toHaveBeenCalledWith('risco');
    expect(screen.getByRole('combobox', { name: 'Linhas' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onLimpar).toHaveBeenCalledTimes(1);
  });

  it('cada vista só oferece o que vale nela', () => {
    const nomes = () => [...screen.queryAllByRole('combobox'), ...screen.queryAllByRole('button', { name: /^(Selecionar|Recolher todos)$/ })]
      .map(e => e.getAttribute('aria-label') ?? e.textContent);
    const recolher = { todosFechados: false, onAlternar: nada };
    montar({ recolher });
    expect(nomes()).toEqual(['Agrupar a lista', 'Recolher todos', 'Selecionar']);
    cleanup();
    montar({ view: 'kanban' });
    expect(nomes()).toEqual(['Agrupar o quadro por']);
    abrirFiltros();
    expect(screen.queryByRole('combobox', { name: 'Linhas' })).toBeNull();
    cleanup();
    sessionStorage.clear();
    // Na Planilha cada coluna tem o próprio filtro, e a contagem mora no pé dela.
    montar({ view: 'planilha' });
    expect(nomes()).toEqual([]);
    expect(screen.queryByText('3 de 4')).toBeNull();
  });

  it('diz quantas de quantas, e recolhe ou abre todos os grupos', () => {
    const onAlternar = vi.fn();
    montar({ recolher: { todosFechados: true, onAlternar } });
    expect(screen.getByRole('status').textContent).toBe('3 de 4');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir todos' }));
    expect(onAlternar).toHaveBeenCalledTimes(1);
  });

  it('selecionando, o botão é a saída', () => {
    const onSelecionar = vi.fn();
    montar({ selecionando: true, onSelecionar });
    fireEvent.click(screen.getByRole('button', { name: 'Sair da seleção', pressed: true }));
    expect(onSelecionar).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no celular, "Selecionar" fecha os filtros: a lista precisa da tela', true, 'false'],
    ['no computador os filtros ficam como estavam', false, 'true'],
  ])('%s', (_, celular, abertos) => {
    vi.stubGlobal('matchMedia', () => ({ matches: celular, addEventListener: nada, removeEventListener: nada }));
    const onSelecionar = vi.fn();
    montar({ onSelecionar });
    abrirFiltros();
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar' }));
    const filtros = screen.getByRole('button', { name: 'Filtros' });
    expect(filtros.getAttribute('aria-expanded')).toBe(abertos);
    // Lá o botão some junto com o painel, e o foco não pode cair no vazio.
    expect(document.activeElement === filtros).toBe(celular);
    expect(onSelecionar).toHaveBeenCalledTimes(1);
  });
});
