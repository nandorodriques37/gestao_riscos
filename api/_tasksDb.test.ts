import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { ensureTasksSchema, createTask, updateTaskById, type Sql } from './_tasksDb.js';

// Testa a camada de acesso a dados das Tarefas contra um Postgres real
// (pglite, em memória) — mesma engine usada em produção (Neon), garantindo
// que a checagem de concorrência otimista (coluna `version`) funcione de
// verdade, não apenas contra um mock. Independente de `_db.test.ts` (riscos).
let pg: PGlite;
let sql: Sql;

beforeAll(async () => {
  pg = new PGlite();
  sql = async (text, params = []) => {
    const result = await pg.query(text, params as unknown[]);
    return result.rows as Record<string, unknown>[];
  };
  await ensureTasksSchema(sql, { semear: true });
});

afterAll(async () => {
  await pg.close();
});

describe('ensureTasksSchema — seed inicial', () => {
  it('popula a tabela com as tarefas da planilha na primeira execução', async () => {
    const rows = await sql('select count(*)::int as count from tasks');
    expect(Number(rows[0].count)).toBeGreaterThan(0);
  });
});

describe('nota GUT — o servidor parou de ler e de escrever', () => {
  it('a tarefa devolvida não carrega g, u, t, e o PATCH ignora esses campos', async () => {
    const created = await createTask(sql, { tarefa: 'sem nota' });
    expect(created).not.toHaveProperty('g');
    expect(created).not.toHaveProperty('u');
    expect(created).not.toHaveProperty('t');

    // `g` fora da allowlist: sem campo reconhecido, o PATCH não grava nada.
    await updateTaskById(sql, created.id, { g: 5 } as never);
    const linha = await sql('select g, u, t from tasks where id = $1', [created.id]);
    expect(linha[0]).toEqual({ g: null, u: null, t: null });
  });

  it('as colunas físicas continuam no banco (serão apagadas à parte)', async () => {
    const cols = await sql(
      `select column_name from information_schema.columns where table_name = 'tasks' and column_name in ('g','u','t')`,
    );
    expect(cols).toHaveLength(3);
  });

  it('a semeadura não grava a nota antiga', async () => {
    const comNota = await sql('select count(*)::int as n from tasks where g is not null or u is not null or t is not null');
    expect(Number(comNota[0].n)).toBe(0);
  });
});

describe('updateTaskById — concorrência otimista', () => {
  it('cria uma tarefa com version = 1', async () => {
    const created = await createTask(sql, { tipo: 'Estudo', tarefa: 'teste' });
    expect(created.version).toBe(1);
  });

  it('sem expectedVersion, atualiza incondicionalmente e incrementa a versão', async () => {
    const created = await createTask(sql, { tarefa: 'A' });
    const result = await updateTaskById(sql, created.id, { tarefa: 'B' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.task.tarefa).toBe('B');
      expect(result.task.version).toBe(2);
    }
  });

  it('com expectedVersion correto, atualiza normalmente', async () => {
    const created = await createTask(sql, { tarefa: 'A' });
    const result = await updateTaskById(sql, created.id, { tarefa: 'B' }, created.version);
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.task.version).toBe(2);
  });

  it('com expectedVersion desatualizado, retorna conflict com a tarefa atual', async () => {
    const created = await createTask(sql, { obs: 'original' });
    // simula outro usuário gravando primeiro (version 1 -> 2)
    await updateTaskById(sql, created.id, { obs: 'de outro usuário' });
    // este cliente ainda acha que está na version 1 (desatualizado)
    const result = await updateTaskById(sql, created.id, { obs: 'minha edição' }, created.version);
    expect(result.status).toBe('conflict');
    if (result.status === 'conflict') {
      expect(result.task.obs).toBe('de outro usuário');
      expect(result.task.version).toBe(2);
    }
  });

  it('em conflito, a gravação perdedora não é aplicada no banco', async () => {
    const created = await createTask(sql, { obs: 'original' });
    await updateTaskById(sql, created.id, { obs: 'primeiro' });
    await updateTaskById(sql, created.id, { obs: 'não deveria aparecer' }, created.version);
    const rows = await sql('select * from tasks where id = $1', [created.id]);
    expect(rows[0].obs).toBe('primeiro');
  });

  it('retorna not_found para um id inexistente', async () => {
    const result = await updateTaskById(sql, '00000000-0000-0000-0000-000000000000', { tarefa: 'X' });
    expect(result.status).toBe('not_found');
  });
});

describe('fila de execução — Agora, no máximo 3 por pessoa', () => {
  const DONO = '11111111-1111-4111-8111-111111111111';
  const OUTRO = '22222222-2222-4222-8222-222222222222';

  it('tarefa nova entra em "depois" por padrão', async () => {
    const t = await createTask(sql, { tarefa: 'sem fila' });
    expect(t.fila).toBe('depois');
  });

  it('aceita três no Agora e recusa a quarta, na criação', async () => {
    for (let i = 0; i < 3; i++) {
      await createTask(sql, { tarefa: `agora ${i}`, dono_id: DONO, fila: 'agora' });
    }
    await expect(createTask(sql, { tarefa: 'quarta', dono_id: DONO, fila: 'agora' }))
      .rejects.toMatchObject({ code: 'limite_agora' });
    // Outra pessoa tem as próprias vagas.
    const ok = await createTask(sql, { tarefa: 'de outro', dono_id: OUTRO, fila: 'agora' });
    expect(ok.fila).toBe('agora');
  });

  it('recusa na edição: mover a quarta para o Agora e passar a tarefa de dono', async () => {
    const fora = await createTask(sql, { tarefa: 'fora', dono_id: DONO, fila: 'proximo' });
    const r1 = await updateTaskById(sql, fora.id, { fila: 'agora' });
    expect(r1).toMatchObject({ status: 'invalid', code: 'limite_agora' });

    const doOutro = await createTask(sql, { tarefa: 'migra', dono_id: OUTRO, fila: 'agora' });
    const r2 = await updateTaskById(sql, doOutro.id, { dono_id: DONO });
    expect(r2).toMatchObject({ status: 'invalid', code: 'limite_agora' });
  });

  it('concluir libera a vaga', async () => {
    const abertas = await sql(
      `select id from tasks where dono_id = $1 and fila = 'agora' limit 1`, [DONO],
    );
    await updateTaskById(sql, String(abertas[0].id), { status: 'Concluída' });
    const nova = await createTask(sql, { tarefa: 'cabe agora', dono_id: DONO, fila: 'agora' });
    expect(nova.fila).toBe('agora');
  });

  it('sem dono não entra no Agora e fila desconhecida é recusada', async () => {
    await expect(createTask(sql, { tarefa: 'órfã', fila: 'agora' }))
      .rejects.toMatchObject({ code: 'sem_dono' });
    const t = await createTask(sql, { tarefa: 'x' });
    const r = await updateTaskById(sql, t.id, { fila: 'urgente' as never });
    expect(r).toMatchObject({ status: 'invalid', code: 'fila_invalida' });
  });

  it('editar o título de quem já está no Agora com o Agora cheio continua permitido', async () => {
    const lotado = await sql(`select id from tasks where dono_id = $1 and fila = 'agora' limit 1`, [DONO]);
    const r = await updateTaskById(sql, String(lotado[0].id), { tarefa: 'renomeada' });
    expect(r.status).toBe('ok');
  });
});

describe('fila_desde — há quanto tempo na fila atual', () => {
  const ANTIGO = '2026-01-10T12:00:00.000Z';

  async function envelhecer(id: string) {
    await sql('update tasks set fila_desde = $1 where id = $2', [ANTIGO, id]);
  }

  it('nasce com o instante da criação', async () => {
    const t = await createTask(sql, { tarefa: 'relógio' });
    expect(t.fila_desde).toBeTruthy();
    expect(Date.now() - Date.parse(t.fila_desde!)).toBeLessThan(60_000);
  });

  it('trocar de fila zera; regravar a mesma fila ou outro campo, não', async () => {
    const t = await createTask(sql, { tarefa: 'parada', fila: 'proximo' });
    await envelhecer(t.id);
    const mesma = await updateTaskById(sql, t.id, { fila: 'proximo', obs: 'x' });
    expect(mesma.status === 'ok' && mesma.task.fila_desde).toBe(ANTIGO);
    const outro = await updateTaskById(sql, t.id, { detalhes: 'y' });
    expect(outro.status === 'ok' && outro.task.fila_desde).toBe(ANTIGO);
    const trocou = await updateTaskById(sql, t.id, { fila: 'depois' });
    expect(trocou.status === 'ok' && trocou.task.fila_desde).not.toBe(ANTIGO);
  });

  it('linha de antes da coluna recebe a última gravação, nunca "agora"', async () => {
    const t = await createTask(sql, { tarefa: 'legada' });
    await sql('update tasks set fila_desde = null, updated_at = $1 where id = $2', [ANTIGO, t.id]);
    await ensureTasksSchema(sql);
    const [linha] = await sql('select fila_desde from tasks where id = $1', [t.id]);
    expect(new Date(linha.fila_desde as string).toISOString()).toBe(ANTIGO);
  });
});
