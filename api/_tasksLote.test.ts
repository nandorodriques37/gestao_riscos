import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { Sql } from './_db.js';
import { ensureTudo } from './_schema.js';
import { pessoas } from './_portfolioDb.js';
import { createTask, type StoredTask } from './_tasksDb.js';
import { atualizarTarefasEmLote, converterObservacoes } from './_tasksLote.js';
import router from './_router.js';

// O lote é tudo ou nada, e o Agora é conferido no lote inteiro: mandar quatro
// tarefas da mesma pessoa não pode deixar três no Agora e uma recusada.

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
  await sql('delete from tasks');
  await sql('delete from pessoas');
  await sql('delete from operacoes_app');
});

let n = 0;
const chave = () => `lote-tarefas-${++n}`;
const itens = (...ts: StoredTask[]) => ts.map(t => ({ id: t.id, version: t.version }));
const nova = (dono_id: string | null, extra: Record<string, unknown> = {}) =>
  createTask(sql, { tarefa: `T${++n}`, dono_id, prazo: '2026-12-31', fila: 'depois', ...extra });
const ler = async (id: string) => (await sql('select * from tasks where id = $1', [id]))[0];

async function cenario() {
  const ana = await pessoas.create(sql, { nome: 'Ana Souza', ativo: true });
  const bia = await pessoas.create(sql, { nome: 'Bia Lima', ativo: true });
  return { ana, bia };
}

describe('atualizarTarefasEmLote', () => {
  it('move a fila de todas e devolve as tarefas novas, na ordem pedida', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id), b = await nova(ana.id);
    const r = await atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(b, a), acao: { fila: 'proximo' } }, 'Ana');
    expect(r.tarefas.map(t => t.id)).toEqual([b.id, a.id]);
    expect(r.tarefas.every(t => t.fila === 'proximo' && t.version === 2)).toBe(true);
  });

  it('confere o Agora no lote inteiro: 1 + 3 da mesma pessoa é recusado e nada grava', async () => {
    const { ana } = await cenario();
    await nova(ana.id, { fila: 'agora' });
    const a = await nova(ana.id), b = await nova(ana.id), c = await nova(ana.id);
    await expect(atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(a, b, c), acao: { fila: 'agora' } }, 'x'))
      .rejects.toMatchObject({ status: 422, code: 'limite_agora', message: expect.stringMatching(/Ana Souza ficaria com 4 de 3/) });
    for (const t of [a, b, c]) expect((await ler(t.id)).fila).toBe('depois');
  });

  it('1 + 2 cabe; tarefa marcada que já estava no Agora não conta duas vezes', async () => {
    const { ana } = await cenario();
    const ja = await nova(ana.id, { fila: 'agora' });
    const a = await nova(ana.id), b = await nova(ana.id);
    const r = await atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(ja, a, b), acao: { fila: 'agora' } }, 'x');
    expect(r.tarefas.every(t => t.fila === 'agora')).toBe(true);
  });

  it('passar para confere o Agora de quem recebe', async () => {
    const { ana, bia } = await cenario();
    await nova(bia.id, { fila: 'agora' }); await nova(bia.id, { fila: 'agora' });
    const a = await nova(ana.id, { fila: 'agora' }), b = await nova(ana.id, { fila: 'agora' });
    await expect(atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(a, b), acao: { dono_id: bia.id } }, 'x'))
      .rejects.toMatchObject({ code: 'limite_agora', message: expect.stringMatching(/Bia Lima ficaria com 4 de 3/) });
    // Fora do Agora, passa.
    const c = await nova(ana.id);
    const r = await atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(c), acao: { dono_id: bia.id } }, 'x');
    expect(r.tarefas[0].dono_id).toBe(bia.id);
  });

  it('sem dono não entra no Agora', async () => {
    await cenario();
    const a = await nova(null);
    await expect(atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(a), acao: { fila: 'agora' } }, 'x'))
      .rejects.toMatchObject({ status: 422, code: 'sem_dono' });
  });

  it('concluir e tirar do Agora passam mesmo com a pessoa acima do limite', async () => {
    const { ana } = await cenario();
    const ts: Awaited<ReturnType<typeof nova>>[] = [];
    // Excesso que só entra por fora da API (semeadura, SQL direto).
    for (let i = 0; i < 5; i++) ts.push(await nova(ana.id));
    await sql(`update tasks set fila = 'agora' where dono_id = $1`, [ana.id]);
    const atuais = await Promise.all(ts.map(t => ler(t.id)));
    const v = (i: number) => ({ id: ts[i].id, version: Number(atuais[i].version) });
    const r1 = await atualizarTarefasEmLote(sql, { chave: chave(), itens: [v(0)], acao: { status: 'Concluída' } }, 'x');
    expect(r1.tarefas[0].status).toBe('Concluída');
    const r2 = await atualizarTarefasEmLote(sql, { chave: chave(), itens: [v(1), v(2)], acao: { fila: 'depois' } }, 'x');
    expect(r2.tarefas.every(t => t.fila === 'depois')).toBe(true);
  });

  it('uma versão vencida desfaz o lote inteiro (409)', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id), b = await nova(ana.id);
    await sql(`update tasks set tarefa = 'editada', version = version + 1 where id = $1`, [b.id]);
    await expect(atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(a, b), acao: { prazo: '2027-01-15' } }, 'x'))
      .rejects.toMatchObject({ status: 409, message: expect.stringMatching(/"editada" mudou/) });
    expect((await ler(a.id)).version).toBe(1);
  });

  it('valida a ação: uma só, com valor conhecido', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id);
    const pedir = (acao: unknown) => atualizarTarefasEmLote(sql, { chave: chave(), itens: itens(a), acao }, 'x');
    await expect(pedir({ fila: 'agora', prazo: '2027-01-01' })).rejects.toMatchObject({ status: 400 });
    await expect(pedir({ status: 'Cancelada' })).rejects.toMatchObject({ status: 400 });
    await expect(pedir({ prazo: '0202-01-01' })).rejects.toMatchObject({ status: 400 });
    await expect(pedir({ dono_id: '00000000-0000-0000-0000-000000000000' })).rejects.toMatchObject({ code: 'sem_dono' });
    await expect(atualizarTarefasEmLote(sql, { chave: chave(), itens: [], acao: { fila: 'depois' } }, 'x'))
      .rejects.toMatchObject({ status: 400 });
  });

  it('repetir a mesma chave devolve a resposta confirmada', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id);
    const pedido = { chave: chave(), itens: itens(a), acao: { prazo: '2027-01-15' } };
    const r1 = await atualizarTarefasEmLote(sql, pedido, 'x');
    const r2 = await atualizarTarefasEmLote(sql, pedido, 'x');
    expect(r2.tarefas[0].version).toBe(r1.tarefas[0].version);
    expect((await ler(a.id)).version).toBe(2);
  });

  it('POST /api/tasks/lote passa pelo roteador e devolve o código da recusa', async () => {
    const { ana } = await cenario();
    await nova(ana.id, { fila: 'agora' }); await nova(ana.id, { fila: 'agora' }); await nova(ana.id, { fila: 'agora' });
    const a = await nova(ana.id);
    let status = 0; let corpo: Record<string, unknown> = {};
    const res = {
      status(s: number) { status = s; return this; },
      json(b: Record<string, unknown>) { corpo = b; return this; },
      setHeader() { return this; },
    };
    await router({ method: 'POST', url: '/api/tasks/lote', query: {}, headers: {},
      body: { chave: chave(), itens: itens(a), acao: { fila: 'agora' } } } as never, res as never, sql);
    expect(status).toBe(422);
    expect(corpo.code).toBe('limite_agora');
  });
});

describe('converterObservacoes', () => {
  const OBS = 'Urgência: Alta; Quem aguarda: V360, Graziela; Origem: Grupo Alta 16/12; João questionou o lead time';

  it('preenche quem aguarda e origem e deixa as Observações como estavam', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id, { obs: OBS });
    const r = await converterObservacoes(sql, { chave: chave(), itens: itens(a) }, 'x');
    expect(r.tarefas[0]).toMatchObject({ quem_aguarda: 'V360, Graziela', origem: 'Grupo Alta 16/12', obs: OBS });
  });

  it('não sobrescreve campo já preenchido e ignora observação sem rótulo', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id, { obs: OBS, quem_aguarda: 'Diretoria' });
    const b = await nova(ana.id, { obs: 'Pedidos não foram emitidos' });
    const r = await converterObservacoes(sql, { chave: chave(), itens: itens(a, b) }, 'x');
    expect(r.tarefas).toHaveLength(1);
    expect(r.tarefas[0]).toMatchObject({ quem_aguarda: 'Diretoria', origem: 'Grupo Alta 16/12' });
    expect((await ler(b.id)).version).toBe(1);
  });

  it('observação editada depois da prévia desfaz tudo (409)', async () => {
    const { ana } = await cenario();
    const a = await nova(ana.id, { obs: OBS }), b = await nova(ana.id, { obs: OBS });
    await sql(`update tasks set obs = 'outra', version = version + 1 where id = $1`, [b.id]);
    await expect(converterObservacoes(sql, { chave: chave(), itens: itens(a, b) }, 'x')).rejects.toMatchObject({ status: 409 });
    expect((await ler(a.id)).quem_aguarda).toBe('');
  });
});
