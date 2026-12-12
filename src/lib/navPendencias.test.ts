import { expect, it } from 'vitest';
import { pendenciasDoTrilho } from './navPendencias';
import type { Lacuna } from './portfolioMetrics';

const lacuna = (chave: Lacuna['chave'], n: number) => ({ chave, n, ids: [] }) as unknown as Lacuna;

it('sem lacunas e sem objetivos não há selo nenhum', () => {
  expect(pendenciasDoTrilho([], 0)).toEqual({});
});

it('o selo do Painel é a soma das lacunas, em alarme', () => {
  const p = pendenciasDoTrilho([lacuna('iniciativa_parada', 3), lacuna('risco_sem_tratamento', 20)], 0);
  expect(p.painel).toEqual({ n: 23, alarme: true });
});

it('cada destino lê a sua lacuna', () => {
  const p = pendenciasDoTrilho([
    lacuna('iniciativa_parada', 2),
    lacuna('risco_sem_tratamento', 20),
    lacuna('trabalho_atrasado', 4),
  ], 0);
  expect(p.iniciativas).toEqual({ n: 2, alarme: true });
  expect(p.registro).toEqual({ n: 20, alarme: true });
  expect(p.tarefas).toEqual({ n: 4, alarme: true });
});

it('lacuna zerada não ganha selo no próprio destino', () => {
  const p = pendenciasDoTrilho([lacuna('iniciativa_parada', 0), lacuna('trabalho_atrasado', 1)], 0);
  expect(p.iniciativas).toBeUndefined();
  expect(p.tarefas).toBeDefined();
});

it('Objetivos mostra quantos há, em neutro', () => {
  expect(pendenciasDoTrilho([], 5).objetivos).toEqual({ n: 5, alarme: false });
});
