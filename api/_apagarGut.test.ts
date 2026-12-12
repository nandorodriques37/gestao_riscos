import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { apagarColunasGut } from './_apagarGut.js';
import { ensureTudo } from './_schema.js';
import type { Sql } from './_db.js';

async function banco(): Promise<Sql> {
  const db = new PGlite();
  const sql: Sql = async (t, p) => (await db.query(t, p as unknown[])).rows as Record<string, unknown>[];
  await ensureTudo(sql, { seed: false } as never);
  return sql;
}

describe('apagarColunasGut', () => {
  it('apaga g/u/t uma vez e a segunda execução não faz nada', async () => {
    const sql = await banco();
    await sql(`insert into tasks (tarefa, g, u, t) values ('x', 5, 4, 3)`);
    const a = await apagarColunasGut(sql);
    expect(a).toEqual({ jaExecutada: false, comNota: 1 });
    const cols = await sql(`select column_name from information_schema.columns where table_name='tasks' and column_name in ('g','u','t')`);
    expect(cols).toHaveLength(0);
    expect((await apagarColunasGut(sql)).jaExecutada).toBe(true);
  });
});
