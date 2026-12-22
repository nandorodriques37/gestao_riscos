// Camada de acesso a dados compartilhada pela API serverless (Vercel Functions,
// via Neon) e pelo middleware de desenvolvimento (pglite). Toda a lógica SQL
// fica aqui, parametrizada por um executor `Sql` para ser testável e portável.
import { neon, Pool, neonConfig } from '@neondatabase/serverless';
import WebSocket from 'ws';
import { INITIAL_RECORDS } from './_seed.js';
import { toDateISO } from './_table.js';
import type { AcaoItem, RiskRecord, SituacaoRisco } from '../src/types.js';

/** Executor SQL mínimo: recebe texto parametrizado ($1, $2, …) e retorna as linhas. */
export type Sql = ((text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>) & {
  transaction?: <T>(run: (sql: Sql) => Promise<T>) => Promise<T>;
};

export interface StoredRiskRecord extends RiskRecord {
  id: string;
  version: number;
}

/** Resultado de uma tentativa de atualização com checagem de concorrência otimista. */
export type UpdateOutcome =
  | { status: 'ok'; record: StoredRiskRecord }
  | { status: 'conflict'; record: StoredRiskRecord }
  | { status: 'not_found' };

/** Campos editáveis do registro (na ordem das colunas da tabela). */
export const RECORD_FIELDS = [
  'area', 'rotina', 'categoria', 'risco', 'resposta',
  'probab', 'impact', 'acoes', 'acoes_itens', 'resultado',
  'esforco', 'impacto2', 'gravidade',
  'recurso', 'responsavel', 'status', 'obs',
  'exposicao_rs', 'causa_raiz', 'situacao', 'data_situacao',
] as const;

type RecordField = (typeof RECORD_FIELDS)[number];

const NUMERIC_FIELDS = new Set<RecordField>([
  'probab', 'impact', 'esforco', 'impacto2', 'gravidade', 'exposicao_rs',
]);
/** Campos gravados como jsonb — precisam de serialização própria, não de coerção para texto. */
const JSON_FIELDS = new Set<RecordField>(['acoes_itens']);
/** Colunas `date` — vazio vira null, e a leitura normaliza para 'YYYY-MM-DD'. */
const DATE_FIELDS = new Set<RecordField>(['data_situacao']);
const FIELD_SET = new Set<string>(RECORD_FIELDS);

/** Cria o executor de produção conectado ao Neon (Postgres). */
export function neonSql(): Sql {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('DATABASE_URL não configurada — conecte um banco Neon no Vercel.');
  const sql = neon(url);
  const executar: Sql = (text, params = []) => sql.query(text, params) as Promise<Record<string, unknown>[]>;
  executar.transaction = async run => {
    neonConfig.webSocketConstructor = WebSocket;
    const pool = new Pool({ connectionString: url });
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tx: Sql = async (text, params = []) => (await client.query(text, params)).rows;
        const result = await run(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally { client.release(); }
    } finally { await pool.end(); }
  };
  return executar;
}

function toNumberOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  return typeof v === 'number' ? v : Number(v);
}

/** jsonb chega desserializado no Neon e no pglite; texto é aceito por segurança. */
function toAcoesItens(v: unknown): AcaoItem[] {
  if (Array.isArray(v)) return v as AcaoItem[];
  if (typeof v === 'string' && v.trim() !== '') {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) return parsed as AcaoItem[];
    } catch { /* valor inválido no banco — trata como lista vazia */ }
  }
  return [];
}

function rowToRecord(row: Record<string, unknown>): StoredRiskRecord {
  return {
    id: String(row.id),
    area: (row.area as string) ?? '',
    rotina: (row.rotina as string) ?? '',
    categoria: (row.categoria as string) ?? '',
    risco: (row.risco as string) ?? '',
    resposta: (row.resposta as string) ?? '',
    probab: toNumberOrNull(row.probab),
    impact: toNumberOrNull(row.impact),
    acoes: (row.acoes as string) ?? '',
    acoes_itens: toAcoesItens(row.acoes_itens),
    resultado: (row.resultado as string) ?? '',
    esforco: toNumberOrNull(row.esforco),
    impacto2: toNumberOrNull(row.impacto2),
    gravidade: toNumberOrNull(row.gravidade),
    recurso: (row.recurso as string) ?? '',
    responsavel: (row.responsavel as string) ?? '',
    status: (row.status as string) ?? '',
    obs: (row.obs as string) ?? '',
    exposicao_rs: toNumberOrNull(row.exposicao_rs),
    causa_raiz: (row.causa_raiz as string) ?? '',
    situacao: ((row.situacao as SituacaoRisco) ?? '') as SituacaoRisco,
    data_situacao: toDateISO(row.data_situacao),
    version: Number(row.version ?? 1),
  };
}

function fieldValue(rec: Partial<RiskRecord>, field: RecordField): unknown {
  const v = rec[field];
  if (NUMERIC_FIELDS.has(field)) return v == null || v === '' ? null : v;
  if (DATE_FIELDS.has(field)) return v == null || v === '' ? null : v;
  if (JSON_FIELDS.has(field)) return JSON.stringify(Array.isArray(v) ? v : []);
  return v ?? '';
}

/** Placeholder do campo na SQL — campos jsonb viajam como texto e precisam do cast. */
function placeholder(field: RecordField, n: number): string {
  return JSON_FIELDS.has(field) ? `$${n}::jsonb` : `$${n}`;
}

export interface OpcoesSchema {
  /**
   * Autoriza popular a tabela vazia com os registros iniciais.
   *
   * Omitido, vale o que `SEED_ON_EMPTY` disser — e ela vem desligada. O padrão
   * é NÃO semear porque a semeadura dispara em qualquer base vazia, inclusive
   * numa produção que ficou vazia por acidente: em vez de o app abrir em branco
   * e alguém investigar, ele reabriria com 62 registros de exemplo misturados
   * ao que sobrou, sem aviso nenhum.
   *
   * Quem quer semear diz explicitamente: o servidor de desenvolvimento e os
   * testes passam `{ semear: true }`; a primeira publicação de uma base nova
   * liga `SEED_ON_EMPTY=1`, confere e desliga.
   */
  semear?: boolean;
}

export function deveSemear(opts: OpcoesSchema = {}): boolean {
  return opts.semear ?? process.env.SEED_ON_EMPTY === '1';
}

export async function ensureSchema(sql: Sql, opts: OpcoesSchema = {}): Promise<void> {
  await sql(`
    create table if not exists risk_records (
      id          uuid primary key default gen_random_uuid(),
      position    integer not null default 0,
      area        text not null default '',
      rotina      text not null default '',
      categoria   text not null default '',
      risco       text not null default '',
      resposta    text not null default '',
      probab      numeric,
      impact      numeric,
      acoes       text not null default '',
      acoes_itens jsonb not null default '[]'::jsonb,
      resultado   text not null default '',
      esforco     numeric,
      impacto2    numeric,
      gravidade   numeric,
      recurso     text not null default '',
      responsavel text not null default '',
      status      text not null default '',
      obs         text not null default '',
      exposicao_rs  numeric,
      causa_raiz    text not null default '',
      situacao      text not null default '',
      data_situacao date,
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now(),
      version     integer not null default 1
    )
  `);
  // Migrações para bancos já existentes (criados antes destas colunas).
  await sql('alter table risk_records add column if not exists version integer not null default 1');
  await sql("alter table risk_records add column if not exists acoes_itens jsonb not null default '[]'::jsonb");
  await sql('alter table risk_records add column if not exists exposicao_rs numeric');
  await sql("alter table risk_records add column if not exists causa_raiz text not null default ''");
  await sql("alter table risk_records add column if not exists situacao text not null default ''");
  await sql('alter table risk_records add column if not exists data_situacao date');
  const rows = await sql('select count(*)::int as count from risk_records');
  const count = Number(rows[0]?.count ?? 0);
  if (count > 0) return;

  if (!deveSemear(opts)) {
    console.warn(
      '[db] risk_records está vazia e a semeadura não está autorizada. '
      + 'Se esta base deveria ter dados, restaure um backup — não republique com SEED_ON_EMPTY.',
    );
    return;
  }
  console.log(`[db] tabela vazia — populando com ${INITIAL_RECORDS.length} registros iniciais`);
  await seed(sql);
}

/** Quantidade de registros-semente disponíveis no bundle (diagnóstico). */
export function seedSize(): number {
  return INITIAL_RECORDS.length;
}

export async function countRecords(sql: Sql): Promise<number> {
  const rows = await sql('select count(*)::int as count from risk_records');
  return Number(rows[0]?.count ?? 0);
}

/** Insere os registros iniciais preservando a ordem original. */
async function seed(sql: Sql): Promise<void> {
  if (INITIAL_RECORDS.length === 0) return;
  const cols = ['position', ...RECORD_FIELDS];
  const params: unknown[] = [];
  const valueRows = INITIAL_RECORDS.map((rec, i) => {
    const placeholders = [`$${params.push(i)}`, ...RECORD_FIELDS.map(
      f => placeholder(f, params.push(fieldValue(rec, f))),
    )];
    return `(${placeholders.join(', ')})`;
  });
  const text = `insert into risk_records (${cols.join(', ')}) values ${valueRows.join(', ')}`;
  await sql(text, params);
}

export async function listRecords(sql: Sql): Promise<StoredRiskRecord[]> {
  const rows = await sql('select * from risk_records order by position asc, created_at asc');
  return rows.map(rowToRecord);
}

export async function createRecord(sql: Sql, data: Partial<RiskRecord>): Promise<StoredRiskRecord> {
  const cols = [...RECORD_FIELDS];
  const params = RECORD_FIELDS.map(f => fieldValue(data, f));
  const ph = RECORD_FIELDS.map((f, i) => placeholder(f, i + 1));
  const text = `
    insert into risk_records (position, ${cols.join(', ')})
    values ((select coalesce(max(position), -1) + 1 from risk_records), ${ph.join(', ')})
    returning *`;
  const rows = await sql(text, params);
  return rowToRecord(rows[0]);
}

/**
 * Atualiza um registro. Se `expectedVersion` for informado, a gravação só é
 * aplicada se a versão no banco ainda for essa (concorrência otimista) — evita
 * que a edição de um usuário sobrescreva silenciosamente a de outro no mesmo
 * campo. Sem `expectedVersion`, atualiza incondicionalmente (compatibilidade).
 */
export async function updateRecordById(
  sql: Sql, id: string, patch: Partial<RiskRecord>, expectedVersion?: number,
): Promise<UpdateOutcome> {
  const entries = Object.entries(patch).filter(([k]) => FIELD_SET.has(k));
  if (entries.length === 0) {
    const rows = await sql('select * from risk_records where id = $1', [id]);
    return rows[0] ? { status: 'ok', record: rowToRecord(rows[0]) } : { status: 'not_found' };
  }
  const params: unknown[] = [];
  const sets = entries.map(([k, v]) => {
    const field = k as RecordField;
    params.push(fieldValue({ [k]: v } as Partial<RiskRecord>, field));
    return `${k} = ${placeholder(field, params.length)}`;
  });
  sets.push('updated_at = now()', 'version = version + 1');
  params.push(id);
  let text = `update risk_records set ${sets.join(', ')} where id = $${params.length}`;
  if (expectedVersion != null) {
    params.push(expectedVersion);
    text += ` and version = $${params.length}`;
  }
  text += ' returning *';
  const rows = await sql(text, params);
  if (rows[0]) return { status: 'ok', record: rowToRecord(rows[0]) };

  // Nenhuma linha batida: distingue "não existe" de "existe, mas a versão mudou".
  const current = await sql('select * from risk_records where id = $1', [id]);
  if (!current[0]) return { status: 'not_found' };
  return { status: 'conflict', record: rowToRecord(current[0]) };
}

export async function deleteRecordById(sql: Sql, id: string): Promise<boolean> {
  const rows = await sql('delete from risk_records where id = $1 returning id', [id]);
  return rows.length > 0;
}

/** Todo campo ainda no valor com que a linha nasce: nada foi preenchido. */
const EM_BRANCO = RECORD_FIELDS.map(f => (
  NUMERIC_FIELDS.has(f) || DATE_FIELDS.has(f) ? `${f} is null`
    : JSON_FIELDS.has(f) ? `${f} = '[]'::jsonb`
      : `${f} = ''`
)).join(' and ');

/**
 * Apaga a linha só se ninguém a preencheu nem salvou desde que nasceu, e se
 * nenhuma mitigação aponta para ela. A condição vai no próprio DELETE: conferir
 * antes e apagar depois deixaria uma janela para levar o que outra pessoa
 * acabou de escrever. Devolve a linha apagada, ou null se ela ficou.
 */
export async function deleteRecordIfBlank(sql: Sql, id: string): Promise<StoredRiskRecord | null> {
  const rows = await sql(
    `delete from risk_records
     where id = $1 and version = 1 and ${EM_BRANCO}
       and not exists (select 1 from tasks where risco_id = $1)
     returning *`,
    [id],
  );
  return rows[0] ? rowToRecord(rows[0]) : null;
}

/** Restaura os dados originais: limpa a tabela e reinsere os registros iniciais. */
export async function restoreRecords(sql: Sql): Promise<StoredRiskRecord[]> {
  await sql('delete from risk_records');
  await seed(sql);
  return listRecords(sql);
}
