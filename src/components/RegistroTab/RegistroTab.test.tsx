// @vitest-environment jsdom
import { useState, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcaoRisco, Iniciativa, Objetivo, Pessoa, StoredRiskRecord } from '../../types';
import { FILTRO_VAZIO, type FiltroRiscos } from '../../lib/linhasDeRisco';
import { RegistroTab } from './RegistroTab';

afterEach(cleanup);
beforeEach(() => { sessionStorage.clear(); });

let seq = 0;
function risco(r: Partial<StoredRiskRecord> = {}): StoredRiskRecord {
  return {
    id: `r${++seq}`, version: 1, area: 'S&OP', rotina: '', categoria: '', risco: 'Algum risco', resposta: 'Mitigar',
    probab: 5, impact: 5, acoes: '', resultado: '', esforco: null, impacto2: null, gravidade: null,
    recurso: '', responsavel: '', status: '', obs: '', situacao: '', ...r,
  };
}
const acao = (a: Partial<AcaoRisco>) => ({ id: `a${++seq}`, iniciativa_id: null, descricao: 'x', dono_id: null, prazo: null, status: 'aberta', ...a }) as AcaoRisco;
const PESSOAS = [{ id: 'p1', nome: 'Ana', ativo: true }] as Pessoa[];
const OBJETIVOS = [{ id: 'o1', descricao: 'Reduzir ruptura' }] as Objetivo[];
const INICIATIVAS = [{ id: 'i1', nome: 'Revisar parâmetros', status: 'em_execucao', objetivo_id: 'o1' }] as Iniciativa[];

/** O `App` monta o cabeçalho dos três modos; aqui basta o texto que a Tabela manda. */
const cabecalho = (titulo: ReactNode, subtitulo: string) => (
  <><h1>{titulo}</h1><p data-testid="sub">{subtitulo}</p></>
);

type Props = Parameters<typeof RegistroTab>[0];
function montar(records: StoredRiskRecord[], extra: Partial<Props> = {}, filtroInicial: FiltroRiscos = FILTRO_VAZIO) {
  const chamadas = { onAbrirRisco: vi.fn(), onVerFalta: vi.fn(), onAddRow: vi.fn() };
  function Tela() {
    const [filtro, setFiltro] = useState(filtroInicial);
    return (
      <RegistroTab
        records={records} acoes={[]} iniciativas={INICIATIVAS} objetivos={OBJETIVOS} pessoas={PESSOAS}
        filtro={filtro} onFiltro={setFiltro} cabecalho={cabecalho} {...chamadas} {...extra}
      />
    );
  }
  render(<Tela />);
  return chamadas;
}
const titulo = () => screen.getByRole('heading', { level: 1 }).textContent;
const linhas = () => within(document.querySelector('tbody')!).getAllByRole('row');
const nomes = () => linhas().map(l => l.querySelector('.rol-abrir')!.textContent);
const celulas = (nome: string) => [...screen.getByRole('button', { name: nome }).closest('tr')!.cells].map(c => c.textContent);
const coluna = (nome: string | RegExp) => screen.getByRole('columnheader', { name: nome });
const ordenar = (nome: string) => fireEvent.click(within(coluna(new RegExp(`^${nome}`))).getByRole('button'));

describe('a tabela', () => {
  it('uma linha por risco com o que se usa: nome, nota, estado, objetivo, dono e prioridade', () => {
    const r = risco({
      risco: 'Falta de caixa', rotina: 'GESTÃO', categoria: 'Financeiro', probab: 5, impact: 4, esforco: 2, impacto2: 4, gravidade: 3.5,
      situacao: 'validado', data_situacao: '2026-03-01',
    });
    montar([r, risco({ risco: 'Quase vazio', area: '', probab: null, resposta: 'Evitar' })], {
      acoes: [acao({ risco_id: r.id, iniciativa_id: 'i1', dono_id: 'p1' })],
    });
    expect(screen.getAllByRole('columnheader').map(c => c.textContent)).toEqual(['Risco · 2', 'Criticidade ▼', 'Tratamento', 'Objetivo', 'Dono', 'Prioridade']);
    // "Mitigar" é a resposta de quase toda linha: só a exceção se escreve.
    expect(celulas('Falta de caixa')).toEqual([
      'Falta de caixaS&OP · GESTÃO · Financeiro', 'Crítico20P 5 × I 4', 'iniciativa em execuçãoem 01/03/2026', 'Reduzir ruptura', 'Ana', '5,5',
    ]);
    expect(celulas('Quase vazio')).toEqual(['Quase vazioEvitar', 'dar nota P × I', 'nenhuma ação', 'sem objetivo', 'definir', '—']);
  });

  it('a linha abre o formulário; o que falta abre na aba em que se preenche', () => {
    const { onAbrirRisco } = montar([risco({ id: 'x', risco: 'Sem nota', probab: null })]);
    fireEvent.click(linhas()[0]);
    expect(onAbrirRisco.mock.calls).toEqual([['x']]);
    fireEvent.click(screen.getByRole('button', { name: 'Sem nota' }));
    fireEvent.click(screen.getByRole('button', { name: 'dar nota P × I' }));
    fireEvent.click(screen.getByRole('button', { name: 'definir' }));
    // Um clique, uma abertura: o botão não dispara também o da linha.
    expect(onAbrirRisco.mock.calls.slice(1)).toEqual([['x'], ['x', 'resumo'], ['x', 'tratamento']]);
  });

  it('abre pela criticidade; clicar na coluna ordena, clicar de novo inverte, e a ordem fica na sessão', () => {
    const rs = [risco({ risco: 'B', probab: 2 }), risco({ risco: 'A', probab: null }), risco({ risco: 'C' })];
    montar(rs);
    expect(nomes()).toEqual(['C', 'B', 'A']);
    expect(coluna(/^Criticidade/).getAttribute('aria-sort')).toBe('descending');
    ordenar('Risco');
    expect(nomes()).toEqual(['A', 'B', 'C']);
    expect(coluna(/^Risco/).getAttribute('aria-sort')).toBe('ascending');
    expect(coluna(/^Criticidade/).hasAttribute('aria-sort')).toBe(false);
    ordenar('Risco');
    expect(nomes()).toEqual(['C', 'B', 'A']);
    cleanup();
    montar(rs);
    expect(coluna(/^Risco/).getAttribute('aria-sort')).toBe('descending');
  });

  it('onde o cabeçalho some, a ordem e a densidade estão nos filtros', () => {
    montar([risco({ risco: 'B' }), risco({ risco: 'A' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Ordem' }), { target: { value: 'risco' } });
    expect(nomes()).toEqual(['A', 'B']);
    fireEvent.click(screen.getByRole('button', { name: 'Compacto' }));
    expect(document.querySelector('.rol-pagina')!.getAttribute('data-densidade')).toBe('compact');
    cleanup();
    montar([risco()]);
    expect(document.querySelector('.rol-pagina')!.getAttribute('data-densidade')).toBe('compact');
  });

  it('o filtro recorta e a coluna diz quantos de quantos; sem resultado, oferece limpar', () => {
    montar([risco({ risco: 'Falta de caixa' }), risco({ risco: 'Atraso' })], {}, { ...FILTRO_VAZIO, busca: 'caixa' });
    expect(nomes()).toEqual(['Falta de caixa']);
    expect(screen.getByRole('status').textContent).toBe(' · 1 de 2');
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'zebra' } });
    expect(screen.getByText('Nenhum risco com esses filtros')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(nomes()).toHaveLength(2);
  });

  it('"Faltam dados" pede a lista de quem falta', () => {
    const { onVerFalta } = montar([risco()]);
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Faltam dados' })).getByRole('button', { name: /^Dono/ }));
    expect(onVerFalta).toHaveBeenCalledWith('dono');
  });
});

describe('linhas sem descrição', () => {
  const comAcao = risco({ id: 'b1', risco: '', area: 'CD', rotina: 'Inventário' });
  const vazia = risco({ id: 'b2', risco: '  ', area: '' });
  const acoes = [acao({ risco_id: 'b1', descricao: 'Contar o estoque', status: 'concluida' })];
  const grupo = () => screen.queryByRole('group', { name: 'Linhas sem descrição' });

  it('esperam recolhidas no fim, fora da conta, com o que se sabe delas', () => {
    const { onAbrirRisco } = montar([risco(), comAcao, vazia], { acoes });
    expect(linhas()).toHaveLength(1);
    expect(grupo()!.textContent).toBe('▸Linhas sem descrição2 linhasnão contam como risco; 1 tem ação sem a ameaça escrita');
    fireEvent.click(screen.getByRole('button', { name: 'Linhas sem descrição', expanded: false }));
    const itens = within(grupo()!).getAllByRole('listitem');
    expect(itens.map(i => i.textContent)).toEqual(['Contar o estoqueCD · InventárioDescrever a ameaça', 'Linha em brancoDescrever a ameaça']);
    fireEvent.click(within(itens[0]).getByRole('button'));
    expect(onAbrirRisco).toHaveBeenCalledWith('b1', 'resumo');
  });

  it('somem com a lista filtrada: não passaram em filtro nenhum', () => {
    montar([risco(), vazia], {}, { ...FILTRO_VAZIO, grupo: 'sem_tratamento' });
    expect(grupo()).toBeNull();
  });

  it('só há linha em branco: o convite e elas, já abertas, para dar para limpar', () => {
    montar([vazia]);
    expect(screen.getByRole('button', { name: '+ Novo risco' })).toBeTruthy();
    expect(within(grupo()!).getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('o título', () => {
  it('diz quantos estão fora da ordem por falta de nota', () => {
    montar([risco({ probab: null }), risco({ impact: null }), risco(), risco({ risco: '' })]);
    expect(titulo()).toBe('2 dos 3 riscos ainda estão sem nota');
    expect(screen.getByTestId('sub').textContent).toBe('Sem probabilidade e impacto, o risco não entra na ordem.');
    cleanup();
    montar([risco(), risco()]);
    expect(titulo()).toBe('2 riscos mapeados, todos com nota');
    expect(screen.getByTestId('sub').textContent).toBe('A criticidade é probabilidade × impacto, de 1 a 25.');
  });

  it('com recorte do Painel, fala do recorte e a barra sai: ela não filtraria nada', () => {
    const a = risco({ id: 'a' });
    const b = risco({ id: 'b', probab: 1 });
    const abrir = (recorte: string, ids: string[]) => { cleanup(); montar([a, b, risco()], { recorte, idsDoRecorte: new Set(ids) }); return titulo(); };
    expect(abrir('risco_sem_objetivo', ['a'])).toBe('1 risco não sustenta objetivo nenhum');
    expect(abrir('risco_sem_objetivo', ['a', 'b'])).toBe('2 riscos não sustentam objetivo nenhum');
    expect(abrir('risco_sem_tratamento', ['a', 'b'])).toBe('2 riscos sem tratamento, 1 deles crítico');
    expect(linhas()).toHaveLength(2);
    expect(screen.queryByRole('group', { name: 'Estado do risco' })).toBeNull();
    // Resolvido o último, o recorte não vira o título do registro inteiro.
    expect(abrir('risco_sem_tratamento', [])).toBe('Nenhum risco sem tratamento');
  });

  it('registro vazio convida com o mesmo verbo do cabeçalho', () => {
    const { onAddRow } = montar([]);
    fireEvent.click(screen.getByRole('button', { name: '+ Novo risco' }));
    expect(onAddRow).toHaveBeenCalledTimes(1);
  });
});
