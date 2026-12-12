// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

it('o KPI de criticidade conta só os riscos mapeados — a linha em branco com P e I não entra', () => {
  render(
    <RegistroTab
      records={[risco({ risco: 'Crítico real' }), risco({ risco: '', probab: 5, impact: 5 }), risco({ risco: '   ', probab: 4, impact: 5 })]}
      acoes={[]} iniciativas={[]} onOpenEdit={vi.fn()} onDeleteRow={vi.fn()} onAddRow={vi.fn()} onExportCSV={vi.fn()}
      areaOptions={[]} categoriaOptions={[]}
    />,
  );
  const valor = (rotulo: string) => screen.getByText(rotulo).closest('.kpi-card')?.querySelector('.kpi-value')?.textContent;
  expect(valor('Criticidade crítica')).toBe('1');
  expect(valor('Riscos mapeados')).toBe('1');
});
