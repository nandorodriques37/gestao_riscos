// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { StoredRiskRecord } from '../../types';
import { RegistroTab } from './RegistroTab';

afterEach(cleanup);
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

function risco(r: Partial<StoredRiskRecord>): StoredRiskRecord {
  return {
    id: `r${Math.random()}`, version: 1, area: 'S&OP', rotina: '', categoria: '', risco: 'Algum risco', resposta: 'Mitigar',
    probab: 5, impact: 5, acoes: '', resultado: '', esforco: null, impacto2: null, gravidade: null,
    recurso: '', responsavel: '', status: '', obs: '', situacao: '', ...r,
  };
}

/** O `App` monta o cabeçalho dos quatro modos; aqui basta o texto que a Tabela manda. */
const cabecalho = (titulo: ReactNode, subtitulo: string) => (
  <><h1 className="page-title">{titulo}</h1><p data-testid="sub">{subtitulo}</p></>
);

it('o KPI de criticidade conta só os riscos mapeados — a linha em branco com P e I não entra', () => {
  render(
    <RegistroTab
      records={[risco({ risco: 'Crítico real' }), risco({ risco: '', probab: 5, impact: 5 }), risco({ risco: '   ', probab: 4, impact: 5 })]}
      acoes={[]} iniciativas={[]} onOpenEdit={vi.fn()} onDeleteRow={vi.fn()} onAddRow={vi.fn()} cabecalho={cabecalho}
      areaOptions={[]} categoriaOptions={[]}
    />,
  );
  const valor = (rotulo: string) => screen.getByText(rotulo).closest('.kpi-card')?.querySelector('.kpi-value')?.textContent;
  expect(valor('Criticidade crítica')).toBe('1');
  expect(valor('Riscos mapeados')).toBe('1');
});

it('vindo do elo "não sustenta objetivo", o título fala do recorte, e não dos sem tratamento', () => {
  const a = risco({ id: 'a', risco: 'Tratado sem objetivo' });
  const b = risco({ id: 'b', risco: 'Outro' });
  const montar = (recorte: string | null, ids: string[] | null) => render(
    <RegistroTab
      records={[a, b]} acoes={[]} iniciativas={[]} recorte={recorte} idsDoRecorte={ids && new Set(ids)}
      onOpenEdit={vi.fn()} onDeleteRow={vi.fn()} onAddRow={vi.fn()} cabecalho={cabecalho}
      areaOptions={[]} categoriaOptions={[]}
    />,
  );
  const titulo = () => document.querySelector('.page-title')?.textContent;

  montar('risco_sem_objetivo', ['a']);
  expect(titulo()).toBe('1 risco não sustenta objetivo nenhum');
  // O subtítulo é sempre o do registro: quem fala do recorte é o aviso.
  expect(screen.getByTestId('sub').textContent).toBe('2 riscos mapeados · criticidade = probabilidade × impacto');
  cleanup();
  montar('risco_sem_objetivo', ['a', 'b']);
  expect(titulo()).toBe('2 riscos não sustentam objetivo nenhum');
  cleanup();
  // Nos outros casos o título continua o do registro inteiro.
  montar('risco_sem_tratamento', ['a', 'b']);
  expect(titulo()).toBe('2 riscos sem tratamento, 2 deles críticos');
  cleanup();
  montar(null, null);
  expect(titulo()).toBe('2 riscos sem tratamento, 2 deles críticos');
});

it('a qualidade do cadastro mede os riscos mapeados; a linha em branco é dita à parte', () => {
  const cheio = risco({
    id: 'cheio', risco: 'Completo', acoes: 'x', esforco: 1, impacto2: 2, gravidade: 3, recurso: 'TI', responsavel: 'Ana', status: 'Em andamento',
  });
  const furado = risco({
    id: 'furado', risco: 'Sem recurso', acoes: 'x', esforco: 1, impacto2: 2, gravidade: 3, responsavel: 'Ana', status: 'Em andamento',
  });
  render(
    <RegistroTab
      records={[cheio, furado, risco({ id: 'b1', risco: '' }), risco({ id: 'b2', risco: ' ' })]}
      acoes={[]} iniciativas={[]} onOpenEdit={vi.fn()} onDeleteRow={vi.fn()} onAddRow={vi.fn()} cabecalho={cabecalho}
      areaOptions={[]} categoriaOptions={[]}
    />,
  );
  const barra = screen.getByRole('group', { name: 'Qualidade do cadastro' });
  // 19 de 20 campos dos dois riscos.
  expect(barra.textContent).toContain('95%');
  expect(barra.textContent).toContain('mais vazios: recurso (1)');
  expect(document.querySelector('.filter-count')?.textContent).toContain('4 de 4 registros, 2 sem descrição');

  fireEvent.click(within(barra).getByRole('button', { name: 'Abrir os incompletos · 1' }));
  expect(document.querySelectorAll('.risk-table tbody tr')).toHaveLength(1);
  expect(document.querySelector('.risk-table tbody')?.textContent).toContain('Sem recurso');
});

it('registro vazio convida com o mesmo verbo do cabeçalho', () => {
  const onAddRow = vi.fn();
  render(
    <RegistroTab
      records={[]} acoes={[]} iniciativas={[]} onOpenEdit={vi.fn()} onDeleteRow={vi.fn()} onAddRow={onAddRow}
      cabecalho={cabecalho} areaOptions={[]} categoriaOptions={[]}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '+ Novo risco' }));
  expect(onAddRow).toHaveBeenCalledTimes(1);
});
