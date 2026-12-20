import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { Sql } from './_db.js';
import { objetivos, krs, medicoes, iniciativas, validarEntidade } from './_portfolioDb.js';
import { ensureTudo } from './_schema.js';
import { krsDoIndicador, MARCA_KRS } from './_migracaoKrs.js';

let pg: PGlite;
let sql: Sql;

beforeEach(async () => {
  pg = new PGlite();
  sql = async (text, params = []) => (await pg.query(text, params as unknown[])).rows as Record<string, unknown>[];
  await ensureTudo(sql);
});

afterEach(async () => {
  await pg.close();
});

const novoObjetivo = (extra: Record<string, unknown> = {}) =>
  objetivos.create(sql, { descricao: 'Objetivo', horizonte: '3-12m', status: 'ativo', ...extra });

describe('migração: indicador do objetivo vira o KR 1', () => {
  async function refazer() {
    await sql('delete from migracoes where nome = $1', [MARCA_KRS]);
    return krsDoIndicador(sql);
  }

  it('copia indicador, partida, meta e prazo; a partida da trilha é a primeira leitura', async () => {
    const o = await novoObjetivo({ indicador: 'Dias de ciclo', unidade: 'dias', baseline: 44, meta: 41, prazo: '2026-12-31' });
    await medicoes.create(sql, { objetivo_id: o.id, data: '2026-10-15', valor: 43 });
    await medicoes.create(sql, { objetivo_id: o.id, data: '2026-09-26', valor: 44 });
    const r = await refazer();
    expect(r).toMatchObject({ jaExecutada: false, krsCriados: 1, leiturasLigadas: 2 });

    const [kr] = (await krs.list(sql)).filter(k => k.objetivo_id === o.id);
    expect(kr).toMatchObject({
      titulo: 'Dias de ciclo', unidade: 'dias', baseline: 44, meta: 41, inicio: '2026-09-26', prazo: '2026-12-31',
    });
    const leituras = (await medicoes.list(sql)).filter(m => m.objetivo_id === o.id);
    expect(leituras.every(m => m.kr_id === kr.id)).toBe(true);
  });

  it('objetivo sem número nenhum fica sem KR (a revisão cobra "Completar KR")', async () => {
    const o = await novoObjetivo();
    await refazer();
    expect((await krs.list(sql)).some(k => k.objetivo_id === o.id)).toBe(false);
  });

  it('roda uma vez: o KR 1 excluído de propósito não volta', async () => {
    const o = await novoObjetivo({ indicador: 'X', meta: 10 });
    await refazer();
    const [kr] = (await krs.list(sql)).filter(k => k.objetivo_id === o.id);
    await krs.remove(sql, kr.id);
    expect(await krsDoIndicador(sql)).toMatchObject({ jaExecutada: true, krsCriados: 0 });
    expect((await krs.list(sql)).some(k => k.objetivo_id === o.id)).toBe(false);
  });

  it('interrompida no meio, a segunda passada não duplica o KR', async () => {
    const o = await novoObjetivo({ indicador: 'X', meta: 10 });
    await refazer();
    await refazer();
    expect((await krs.list(sql)).filter(k => k.objetivo_id === o.id)).toHaveLength(1);
  });

  it('não mexe nas colunas do objetivo', async () => {
    const o = await novoObjetivo({ indicador: 'X', baseline: 1, meta: 10 });
    await refazer();
    expect(await objetivos.byId(sql, o.id)).toMatchObject({ indicador: 'X', baseline: 1, meta: 10, version: o.version });
  });
});

describe('validação do KR', () => {
  it('exige objetivo e título', async () => {
    expect(await validarEntidade(sql, 'krs', { titulo: 'X' }, null)).toMatch(/objetivo/);
    const o = await novoObjetivo();
    expect(await validarEntidade(sql, 'krs', { objetivo_id: o.id, titulo: '  ' }, null)).toMatch(/o que o KR mede/);
    expect(await validarEntidade(sql, 'krs', { objetivo_id: o.id, titulo: 'X' }, null)).toBeNull();
  });

  it('aceita KR sem partida e sem meta (vira "Meta vaga" na revisão, não erro)', async () => {
    const o = await novoObjetivo();
    expect(await validarEntidade(sql, 'krs', { objetivo_id: o.id, titulo: 'X', baseline: null, meta: null }, null)).toBeNull();
  });

  it('recusa o quarto KR do objetivo', async () => {
    const o = await novoObjetivo();
    for (const t of ['A', 'B', 'C']) await krs.create(sql, { objetivo_id: o.id, titulo: t });
    expect(await validarEntidade(sql, 'krs', { objetivo_id: o.id, titulo: 'D' }, null)).toMatch(/já tem 3 KRs/);
  });

  it('o KR não muda de objetivo', async () => {
    const a = await novoObjetivo(), b = await novoObjetivo();
    const kr = await krs.create(sql, { objetivo_id: a.id, titulo: 'X' });
    expect(await validarEntidade(sql, 'krs', { objetivo_id: b.id }, kr)).toMatch(/não muda de objetivo/);
    expect(await validarEntidade(sql, 'krs', { objetivo_id: a.id, meta: 5 }, kr)).toBeNull();
  });

  it('recusa prazo antes do ponto de partida', async () => {
    const o = await novoObjetivo();
    expect(await validarEntidade(sql, 'krs', {
      objetivo_id: o.id, titulo: 'X', inicio: '2026-05-01', prazo: '2026-04-01',
    }, null)).toMatch(/prazo do KR vem antes/);
  });

  it('excluir o KR leva as leituras dele e solta a iniciativa', async () => {
    const o = await novoObjetivo();
    const kr = await krs.create(sql, { objetivo_id: o.id, titulo: 'X' });
    await medicoes.create(sql, { objetivo_id: o.id, kr_id: kr.id, data: '2026-01-01', valor: 1 });
    const ini = await iniciativas.create(sql, { objetivo_id: o.id, kr_id: kr.id, nome: 'I', status: 'backlog' });
    await krs.remove(sql, kr.id);
    expect((await medicoes.list(sql)).some(m => m.kr_id === kr.id)).toBe(false);
    expect((await iniciativas.byId(sql, ini.id))?.kr_id).toBeNull();
  });
});

describe('quem aponta para o KR aponta para um KR do próprio objetivo', () => {
  it('iniciativa: recusa o KR de outro objetivo, aceita o do próprio', async () => {
    const a = await novoObjetivo(), b = await novoObjetivo();
    const krB = await krs.create(sql, { objetivo_id: b.id, titulo: 'B' });
    const ini = await iniciativas.create(sql, { objetivo_id: a.id, nome: 'I', status: 'backlog' });
    expect(await validarEntidade(sql, 'iniciativas', { kr_id: krB.id }, ini)).toMatch(/KR de outro objetivo/);
    // Ao vincular, a iniciativa passa para o objetivo do KR: os dois juntos passam.
    expect(await validarEntidade(sql, 'iniciativas', { kr_id: krB.id, objetivo_id: b.id }, ini)).toBeNull();
  });

  it('iniciativa: mudar só o objetivo com KR preso no antigo é recusado', async () => {
    const a = await novoObjetivo(), b = await novoObjetivo();
    const krA = await krs.create(sql, { objetivo_id: a.id, titulo: 'A' });
    const ini = await iniciativas.create(sql, { objetivo_id: a.id, kr_id: krA.id, nome: 'I', status: 'backlog' });
    expect(await validarEntidade(sql, 'iniciativas', { objetivo_id: b.id }, ini)).toMatch(/KR de outro objetivo/);
    expect(await validarEntidade(sql, 'iniciativas', { objetivo_id: b.id, kr_id: null }, ini)).toBeNull();
  });

  it('iniciativa: editar o nome não relê o KR', async () => {
    const a = await novoObjetivo();
    const ini = await iniciativas.create(sql, { objetivo_id: a.id, nome: 'I', status: 'backlog' });
    expect(await validarEntidade(sql, 'iniciativas', { nome: 'Outro' }, ini)).toBeNull();
  });

  it('leitura: o KR precisa ser do objetivo da leitura', async () => {
    const a = await novoObjetivo(), b = await novoObjetivo();
    const krB = await krs.create(sql, { objetivo_id: b.id, titulo: 'B' });
    expect(await validarEntidade(sql, 'medicoes', {
      objetivo_id: a.id, kr_id: krB.id, data: '2026-01-01', valor: 1,
    }, null)).toMatch(/KR de outro objetivo/);
    expect(await validarEntidade(sql, 'medicoes', {
      objetivo_id: b.id, kr_id: krB.id, data: '2026-01-01', valor: 1,
    }, null)).toBeNull();
  });
});
