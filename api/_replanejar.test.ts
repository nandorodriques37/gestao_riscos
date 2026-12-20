import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { Sql } from './_db.js';
import { ensureTudo } from './_schema.js';
import { iniciativas, marcos, objetivos, validarEntidade } from './_portfolioDb.js';
import { replanejarEmLote } from './_replanejar.js';
import { listarAuditoria } from './_auditoria.js';

// O lote é tudo ou nada: uma versão vencida no meio não pode deixar as
// primeiras iniciativas replanejadas sozinhas.

let pg: PGlite;
let sql: Sql;

beforeAll(async () => {
  pg = new PGlite();
  sql = async (query, params = []) => (await pg.query(query, params as unknown[])).rows as Record<string, unknown>[];
  sql.transaction = run => pg.transaction(async tx => {
    const scoped: Sql = async (query, params = []) => (await tx.query(query, params as unknown[])).rows as Record<string, unknown>[];
    return run(scoped);
  });
  await ensureTudo(sql, { semear: false });
});
afterAll(async () => { await pg.close(); });
beforeEach(async () => {
  await sql('delete from marcos');
  await sql('delete from iniciativas');
  await sql('delete from objetivos');
  await sql('delete from operacoes_app');
});

let n = 0;
async function cenario() {
  const o = await objetivos.create(sql, { descricao: 'Objetivo', status: 'ativo' });
  const a = await iniciativas.create(sql, { objetivo_id: o.id, nome: 'A', status: 'em_execucao', fim_plano_original: '2026-12-18' });
  const b = await iniciativas.create(sql, {
    objetivo_id: o.id, nome: 'B', status: 'em_execucao', fim_plano_original: '2026-11-01', fim_plano_atual: '2026-12-18',
  });
  const m = await marcos.create(sql, { iniciativa_id: a.id, nome: 'Piloto', status: 'previsto', data_plano_atual: '2026-12-10' });
  return { o, a, b, m, chave: `lote-${++n}` };
}

describe('replanejarEmLote', () => {
  it('grava o novo fim, a nova data do marco e o motivo, e guarda o plano original', async () => {
    const { a, b, m, chave } = await cenario();
    const r = await replanejarEmLote(sql, {
      chave, motivo: 'Fornecedor atrasou a entrega',
      iniciativas: [{ id: a.id, version: a.version, fim_plano_atual: '2027-02-28' }, { id: b.id, version: b.version, fim_plano_atual: '2027-03-31' }],
      marcos: [{ id: m.id, version: m.version, data_plano_atual: '2027-01-31' }],
    }, 'Ana');
    expect(r.iniciativas).toHaveLength(2);

    const a2 = await iniciativas.byId(sql, a.id);
    expect(a2).toMatchObject({ fim_plano_original: '2026-12-18', fim_plano_atual: '2027-02-28', motivo_replanejamento: 'Fornecedor atrasou a entrega' });
    // B já tinha original: ele não muda.
    expect(await iniciativas.byId(sql, b.id)).toMatchObject({ fim_plano_original: '2026-11-01', fim_plano_atual: '2027-03-31' });
    // O marco sem original recebe a data que vigorava.
    expect(await marcos.byId(sql, m.id)).toMatchObject({
      data_plano_original: '2026-12-10', data_plano_atual: '2027-01-31', motivo_replanejamento: 'Fornecedor atrasou a entrega',
    });

    const trilha = await listarAuditoria(sql, { registroId: a.id });
    expect(trilha.some(l => l.campo === 'motivo_replanejamento' && l.para === 'Fornecedor atrasou a entrega' && l.autor === 'Ana')).toBe(true);
  });

  it('uma versão vencida no meio desfaz o lote inteiro (409)', async () => {
    const { a, b, m, chave } = await cenario();
    await iniciativas.update(sql, b.id, { nome: 'B editada' }, b.version);
    await expect(replanejarEmLote(sql, {
      chave, motivo: 'x',
      iniciativas: [{ id: a.id, version: a.version, fim_plano_atual: '2027-02-28' }, { id: b.id, version: b.version, fim_plano_atual: '2027-03-31' }],
      marcos: [{ id: m.id, version: m.version, data_plano_atual: '2027-01-31' }],
    }, 'Ana')).rejects.toMatchObject({ status: 409 });
    expect((await iniciativas.byId(sql, a.id))?.fim_plano_atual).toBeNull();
    expect((await marcos.byId(sql, m.id))?.data_plano_atual).toBe('2026-12-10');
  });

  it('exige motivo e data, e recusa marco entregue', async () => {
    const { a, m, chave } = await cenario();
    await expect(replanejarEmLote(sql, { chave, motivo: '  ', iniciativas: [{ id: a.id, version: a.version, fim_plano_atual: '2027-01-01' }] }, 'Ana'))
      .rejects.toMatchObject({ status: 400 });
    await expect(replanejarEmLote(sql, { chave, motivo: 'x', iniciativas: [{ id: a.id, version: a.version, fim_plano_atual: '' }] }, 'Ana'))
      .rejects.toMatchObject({ status: 400 });
    const entregue = await marcos.update(sql, m.id, { status: 'entregue', data_real: '2026-12-09' }, m.version);
    if (entregue.status !== 'ok') throw new Error('falhou o arranjo');
    await expect(replanejarEmLote(sql, {
      chave: chave + 'b', motivo: 'x', marcos: [{ id: m.id, version: entregue.item.version, data_plano_atual: '2027-01-01' }],
    }, 'Ana')).rejects.toThrow(/já foi entregue/);
  });

  it('repetir a mesma chave devolve a resposta confirmada; outra carga com ela é recusada', async () => {
    const { a, chave } = await cenario();
    const pedido = { chave, motivo: 'x', iniciativas: [{ id: a.id, version: a.version, fim_plano_atual: '2027-01-01' }] };
    const r1 = await replanejarEmLote(sql, pedido, 'Ana');
    const r2 = await replanejarEmLote(sql, pedido, 'Ana');
    expect(r2.iniciativas[0].version).toBe(r1.iniciativas[0].version);
    await expect(replanejarEmLote(sql, { ...pedido, motivo: 'y' }, 'Ana')).rejects.toMatchObject({ status: 409 });
  });
});

describe('fim da iniciativa: replanejar exige motivo', () => {
  it('mover um fim já planejado sem motivo é recusado; com motivo passa', async () => {
    const { a, b } = await cenario();
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: '2027-01-01' }, a)).toMatch(/motivo/);
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: '2027-01-01' }, b)).toMatch(/motivo/);
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: '2027-01-01', motivo_replanejamento: 'escopo' }, a)).toBeNull();
  });

  it('salvar o mesmo fim, ou o atual vazio sobre um original, não é replanejar', async () => {
    const { a, b } = await cenario();
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: null }, a)).toBeNull();
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: '2026-12-18' }, a)).toBeNull();
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: '2026-12-18' }, b)).toBeNull();
  });

  it('preencher o fim pela primeira vez não pede motivo', async () => {
    const o = await objetivos.create(sql, { descricao: 'O', status: 'ativo' });
    const i = await iniciativas.create(sql, { objetivo_id: o.id, nome: 'Nova', status: 'backlog' });
    expect(await validarEntidade(sql, 'iniciativas', { fim_plano_atual: '2027-01-01' }, i)).toBeNull();
  });
});
