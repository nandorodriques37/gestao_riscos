// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ActionableItem } from './actionable';
import { buildMatrixPoints, buildRankedList } from './matrixPoints';
import { buildPriorityGroups } from './priorityGroups';
import { RankedList } from './RankedList';
import { ResourceSummary } from './ResourceSummary';

afterEach(cleanup);

const item = (rotulo: string, esforco: number, impacto2: number, gravidade: number, prioriz: number): ActionableItem => ({
  idx: 0, prioriz,
  item: { rotulo, contexto: '', recurso: 'DADOS', status: 'Não iniciado', esforco, impacto2, gravidade },
});
const itens = [item('A', 2.5, 3.5, 4, 5.4), item('B', 2, 5, 4.5, 7), item('C', 2, 5, 4, 6.5)];

it('a lista escreve as notas com vírgula', () => {
  render(
    <RankedList
      items={buildRankedList(itens)} title="Ranking" filterActive={false} selectedRanks={null}
      onItemClick={vi.fn()} onClearFilter={vi.fn()} hoverRank={null} onHover={vi.fn()}
    />,
  );
  expect(screen.getByText('E 2,5 · I 3,5 · G 4')).toBeTruthy();
});

it('o resumo por recurso escreve notas e médias com vírgula', () => {
  render(<ResourceSummary groups={buildPriorityGroups(itens)} substantivo="iniciativas" singular="Iniciativa" colunaContexto="Objetivo" />);
  expect(screen.getByText('Esforço 2,17 · Impacto 4,5 · Gravidade 4,17')).toBeTruthy();
  expect(screen.getByText('Priorização média 6,3')).toBeTruthy();
  const linhas = [...document.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td.num')].map(td => td.textContent));
  expect(linhas).toEqual([['2', '5', '4,5'], ['2', '5', '4'], ['2,5', '3,5', '4']]);
});

it('o ponto da matriz descreve a posição com vírgula', () => {
  const dois = [item('A', 2.5, 3.5, 4, 5.4), item('B', 2.5, 3.5, 4, 5.4)];
  const [ponto] = buildMatrixPoints(dois, null, null);
  expect(ponto.tooltip).toBe('2 no mesmo ponto (esforço 2,5, impacto 3,5): A; B');
  const [sozinho] = buildMatrixPoints([item('C', 1, 4, 4, 7.25)], null, null);
  expect(sozinho.tooltip).toBe('C — Priorização 7,25');
});
