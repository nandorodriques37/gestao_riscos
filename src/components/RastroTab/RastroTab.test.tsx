// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { StoredRiskRecord } from '../../types';
import { RastroTab } from './RastroTab';

afterEach(cleanup);

function risco(id: string, r: Partial<StoredRiskRecord> = {}): StoredRiskRecord {
  return {
    id, version: 1, area: 'S&OP', rotina: '', categoria: '', risco: `Risco ${id}`, resposta: 'Mitigar',
    probab: 5, impact: 5, acoes: '', resultado: '', esforco: null, impacto2: null, gravidade: null,
    recurso: '', responsavel: '', status: '', obs: '', situacao: '', exposicao_rs: null, ...r,
  };
}

function montar(records: StoredRiskRecord[]) {
  const pf = { portfolio: { iniciativas: [], acoes_risco: [], pessoas: [] } } as unknown as UsePortfolio;
  render(
    <RastroTab
      records={records} pf={pf} onAtualizarRisco={vi.fn()} onAbrirRisco={vi.fn()} onAbrirIniciativa={vi.fn()}
      onPromoverAcao={vi.fn()} onIrPara={vi.fn()} cabecalho={titulo => <div>{titulo}</div>}
    />,
  );
}
const semTratamento = () => screen.getAllByText('Sem tratamento')
  .map(e => e.closest('.kpi-card')).find(Boolean) as HTMLElement;

it('sem exposição declarada, diz isso em vez de "R$ 0"', () => {
  montar([risco('a'), risco('b')]);
  expect(semTratamento().textContent).toContain('nenhum risco aberto com exposição declarada');
  expect(semTratamento().textContent).not.toContain('R$ 0');
});

it('com exposição declarada, soma', () => {
  montar([risco('a', { exposicao_rs: 2000 }), risco('b')]);
  expect(semTratamento().textContent).toContain('de exposição aberta no total');
});

it('a contagem da lista usa a mesma base da lista: linha em branco fica fora dos dois lados', () => {
  montar([risco('a'), risco('b'), risco('c', { risco: ' ' })]);
  expect(document.querySelector('.filter-count')?.textContent).toBe('2 de 2');
});
