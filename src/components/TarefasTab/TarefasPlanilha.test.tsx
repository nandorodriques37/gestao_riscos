// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredTask, Task } from '../../types';
import { buildTaskRows } from '../../lib/taskRows';
import { linhasDaPlanilha, type FiltrosPlanilha, type OrdemPlanilha } from '../../lib/planilhaTarefas';
import { SemAgoraContext } from './semAgora';
import { TarefasPlanilha } from './TarefasPlanilha';
import type { CriarNaPlanilha } from './NovaLinhaPlanilha';

afterEach(cleanup);

function tarefa(p: Partial<StoredTask>): StoredTask {
  return {
    id: 't', tipo: '', tarefa: 'Tarefa', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [], quem_aguarda: '', origem: '',
    ...p,
  };
}

const PESSOAS = [
  { id: 'p1', nome: 'Kauan', ativo: true },
  { id: 'p2', nome: 'Hugo Braga', ativo: true },
] as unknown as Pessoa[];

const ROWS = buildTaskRows([
  tarefa({ id: 'a', tipo: 'Apps', tarefa: 'Alfa', detalhes: 'Fazer a', dono_id: 'p1', prazo: '2026-12-30' }),
  tarefa({ id: 'b', tipo: 'Apps', tarefa: 'Beta', dono_id: 'p2', prazo: '2027-01-10' }),
  tarefa({ id: 'c', tipo: 'Processos', tarefa: 'Gama', status: 'Em andamento', dono_id: 'p1' }),
], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-12-21' });

interface Props {
  onSalvar?: (id: string, patch: Partial<Task>) => Promise<boolean>;
  onCriar?: CriarNaPlanilha;
  onAbrir?: (idx: number) => void;
  onConcluir?: (idx: number) => void;
  semAgora?: string | null;
}

function Planilha({ onSalvar = () => Promise.resolve(true), onCriar = () => Promise.resolve(null), onAbrir = () => {}, onConcluir = () => {}, semAgora = null }: Props) {
  const [filtros, setFiltros] = useState<FiltrosPlanilha>({});
  const [ordem, setOrdem] = useState<OrdemPlanilha | null>(null);
  return (
    <SemAgoraContext.Provider value={() => semAgora}>
      <TarefasPlanilha
        linhas={linhasDaPlanilha(ROWS, filtros, ordem)}
        base={ROWS}
        filtros={filtros}
        onFiltros={setFiltros}
        ordem={ordem}
        onOrdem={setOrdem}
        pessoas={PESSOAS}
        onSalvar={onSalvar}
        onAbrir={onAbrir}
        onConcluir={onConcluir}
        onCriar={onCriar}
        autorId="p1"
        frentes={['Apps', 'Processos']}
        contagem="3 de 9"
      />
    </SemAgoraContext.Provider>
  );
}

const grade = () => screen.getByRole('grid', { name: 'Tarefas em planilha' });
const celula = (r: number, col: string) => grade().querySelector<HTMLElement>(`td[data-r="${r}"][data-col="${col}"]`)!;
const titulos = () => [...grade().querySelectorAll('td[data-col="tarefa"] .planilha-texto')].map(e => e.textContent);

describe('TarefasPlanilha', () => {
  it('a contagem mora no pé da grade, ao lado de "+ Nova tarefa"', () => {
    render(<Planilha />);
    const pe = screen.getByRole('button', { name: '+ Nova tarefa' }).parentElement!;
    expect(within(pe).getByRole('status').textContent).toBe('3 de 9');
  });

  it('abre por frente e prazo, com as onze colunas', () => {
    render(<Planilha />);
    expect(titulos()).toEqual(['Alfa', 'Beta', 'Gama']);
    expect(within(grade()).getAllByRole('columnheader')).toHaveLength(11);
  });

  it('clicar no cabeçalho ordena; o terceiro clique volta ao padrão', () => {
    render(<Planilha />);
    const tarefa = screen.getByRole('button', { name: 'Tarefa' });
    fireEvent.click(tarefa);
    fireEvent.click(screen.getByRole('button', { name: 'Tarefa ▲' }));
    expect(titulos()).toEqual(['Gama', 'Beta', 'Alfa']);
    fireEvent.click(screen.getByRole('button', { name: 'Tarefa ▼' }));
    expect(titulos()).toEqual(['Alfa', 'Beta', 'Gama']);
  });

  it('clique edita; Enter grava pelo PATCH e desce para a linha de baixo', async () => {
    const onSalvar = vi.fn(() => Promise.resolve(true));
    render(<Planilha onSalvar={onSalvar} />);
    fireEvent.click(celula(0, 'detalhes'));
    const campo = screen.getByRole('textbox', { name: 'O que precisa ser feito de: Alfa' });
    fireEvent.change(campo, { target: { value: 'Fazer a e b' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(onSalvar).toHaveBeenCalledWith('a', { detalhes: 'Fazer a e b' });
    await waitFor(() => expect(document.activeElement).toBe(celula(1, 'detalhes')));
  });

  it('Shift+Enter quebra a linha no texto longo, sem gravar', () => {
    const onSalvar = vi.fn(() => Promise.resolve(true));
    render(<Planilha onSalvar={onSalvar} />);
    fireEvent.click(celula(0, 'obs'));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Observações de: Alfa' }), { key: 'Enter', shiftKey: true });
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it('Tab grava e anda para a direita; Esc desiste sem gravar', async () => {
    const onSalvar = vi.fn(() => Promise.resolve(true));
    render(<Planilha onSalvar={onSalvar} />);
    fireEvent.click(celula(0, 'frente'));
    const frente = screen.getByRole('combobox', { name: 'Frente de: Alfa' });
    fireEvent.change(frente, { target: { value: 'Dados' } });
    fireEvent.keyDown(frente, { key: 'Tab' });
    expect(onSalvar).toHaveBeenCalledWith('a', { tipo: 'Dados' });
    await waitFor(() => expect(document.activeElement).toBe(celula(0, 'tarefa')));

    fireEvent.keyDown(celula(0, 'tarefa'), { key: 'Enter' });
    const titulo = screen.getByRole('textbox', { name: 'Tarefa de: Alfa' });
    fireEvent.change(titulo, { target: { value: 'Outro' } });
    fireEvent.keyDown(titulo, { key: 'Escape' });
    expect(onSalvar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox', { name: 'Tarefa de: Alfa' })).toBeNull();
  });

  it('setas andam pela grade; digitar numa célula de texto começa a escrever', () => {
    render(<Planilha />);
    act(() => celula(0, 'tarefa').focus());
    fireEvent.keyDown(celula(0, 'tarefa'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(celula(1, 'tarefa'));
    fireEvent.keyDown(celula(1, 'tarefa'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(celula(1, 'detalhes'));
    fireEvent.keyDown(celula(1, 'detalhes'), { key: 'X' });
    expect(screen.getByRole('textbox', { name: 'O que precisa ser feito de: Beta' })).toHaveProperty('value', 'X');
  });

  it('a recusa do servidor marca a célula', async () => {
    render(<Planilha onSalvar={() => Promise.resolve(false)} />);
    fireEvent.click(celula(0, 'origem'));
    const campo = screen.getByRole('textbox', { name: 'Origem de: Alfa' });
    fireEvent.change(campo, { target: { value: 'Comitê' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    await waitFor(() => expect(celula(0, 'origem').hasAttribute('data-recusada-celula')).toBe(true));
  });

  it('fila e status escolhem na lista e gravam na hora; o Agora recusado nem se oferece', () => {
    const onSalvar = vi.fn(() => Promise.resolve(true));
    render(<Planilha onSalvar={onSalvar} semAgora="cheio, 3 de 3" />);
    fireEvent.click(celula(0, 'fila'));
    const fila = screen.getByRole('combobox', { name: 'Fila de: Alfa' });
    expect(within(fila).getByRole('option', { name: 'Agora — cheio, 3 de 3' })).toHaveProperty('disabled', true);
    fireEvent.change(fila, { target: { value: 'proximo' } });
    expect(onSalvar).toHaveBeenCalledWith('a', { fila: 'proximo' });

    fireEvent.click(celula(2, 'status'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Status de: Gama' }), { target: { value: 'Concluída' } });
    expect(onSalvar).toHaveBeenCalledWith('c', { status: 'Concluída' });
  });

  it('conclui pela coluna Tarefa, sem abrir o editor, e o foco fica na grade', () => {
    const onConcluir = vi.fn();
    render(<Planilha onConcluir={onConcluir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Concluir tarefa: Beta' }));
    expect(onConcluir).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('textbox', { name: 'Tarefa de: Beta' })).toBeNull();
    expect(document.activeElement).toBe(celula(1, 'tarefa'));
  });

  it('só os botões da célula ativa entram no Tab', () => {
    render(<Planilha />);
    expect(screen.getByRole('button', { name: 'Concluir tarefa: Alfa' }).tabIndex).toBe(0);
    expect(screen.getByRole('button', { name: 'Concluir tarefa: Beta' }).tabIndex).toBe(-1);
    expect(screen.getByRole('button', { name: 'Abrir detalhes: Beta' }).tabIndex).toBe(-1);
  });

  it('Status vem logo depois de Fila, e o prazo vazio da aberta diz "definir"', () => {
    render(<Planilha />);
    const cols = [...grade().querySelectorAll('th')].map(th => th.dataset.col);
    expect(cols.indexOf('status')).toBe(cols.indexOf('fila') + 1);
    expect(celula(2, 'prazo').textContent).toBe('definir');
  });

  it('Risco é só leitura: clicar não abre editor', () => {
    render(<Planilha />);
    fireEvent.click(celula(0, 'risco'));
    expect(celula(0, 'risco').querySelector('input, textarea, select')).toBeNull();
  });

  it('↗ abre os detalhes sem entrar em edição', () => {
    const onAbrir = vi.fn();
    render(<Planilha onAbrir={onAbrir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir detalhes: Beta' }));
    expect(onAbrir).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('textbox', { name: 'Tarefa de: Beta' })).toBeNull();
  });

  it('o filtro do cabeçalho recorta as linhas; "só" deixa um valor', () => {
    render(<Planilha />);
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar Frente' }));
    const painel = screen.getByRole('group', { name: 'Filtro de Frente' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Só Processos' }));
    expect(titulos()).toEqual(['Gama']);
    expect(screen.getByRole('button', { name: 'Filtrar Frente (1 marcados)' })).toBeTruthy();
    fireEvent.click(within(painel).getByRole('button', { name: 'Limpar' }));
    expect(titulos()).toEqual(['Alfa', 'Beta', 'Gama']);
  });

  it('desmarcar um valor partindo de "todos" esconde só ele', () => {
    render(<Planilha />);
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar Status' }));
    const painel = screen.getByRole('group', { name: 'Filtro de Status' });
    fireEvent.click(within(painel).getByRole('checkbox', { name: /Em andamento/ }));
    expect(titulos()).toEqual(['Alfa', 'Beta']);
  });

  it('+ Nova tarefa cobra título, prazo e dono, e cria com a frente', async () => {
    const onCriar = vi.fn<CriarNaPlanilha>(() => Promise.resolve(null));
    render(<Planilha onCriar={onCriar} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Nova tarefa' }));
    const form = screen.getByRole('form', { name: 'Nova tarefa na planilha' });
    fireEvent.change(within(form).getByLabelText('Título da nova tarefa'), { target: { value: 'Nova' } });
    fireEvent.submit(form);
    expect(within(form).getByRole('alert').textContent).toBe('Escolha o prazo.');
    fireEvent.change(within(form).getByLabelText('Frente'), { target: { value: 'Apps' } });
    fireEvent.change(within(form).getByLabelText('Prazo', { selector: 'input' }), { target: { value: '2027-01-15' } });
    fireEvent.submit(form);
    await waitFor(() => expect(onCriar).toHaveBeenCalledWith({ titulo: 'Nova', prazo: '2027-01-15', donoId: 'p1', frente: 'Apps' }));
  });
});
