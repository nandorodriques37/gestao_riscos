import type { Sql } from './_db.js';

/**
 * Lote I — apaga `tasks.g/u/t` (a nota GUT antiga). IRREVERSÍVEL, por isso:
 * - nunca entra em `ensureTudo` (que roda a cada requisição em produção);
 * - só roda por `scripts/apagar-gut.ts`, que exige `--confirmo` e um backup;
 * - fica sob marca em `migracoes`: segunda execução não faz nada.
 *
 * Antes de apagar, confere que nenhuma tarefa ainda depende do dado: o código
 * não lê as colunas desde o lote B, e este passo existe para o banco acompanhar.
 */
export const MARCA_APAGAR_GUT = 'apagar_gut_tasks';

export interface ResultadoApagarGut {
  jaExecutada: boolean;
  /** Linhas que tinham ao menos uma nota (só informativo — vão embora). */
  comNota: number;
}

export async function apagarColunasGut(sql: Sql): Promise<ResultadoApagarGut> {
  await sql(`create table if not exists migracoes (nome text primary key, em timestamptz not null default now())`);
  const marca = await sql('select 1 from migracoes where nome = $1', [MARCA_APAGAR_GUT]);
  if (marca.length > 0) return { jaExecutada: true, comNota: 0 };

  const cols = await sql(
    `select column_name from information_schema.columns
      where table_name = 'tasks' and column_name in ('g','u','t')`,
  );
  let comNota = 0;
  if (cols.length === 3) {
    const r = await sql('select count(*)::int as n from tasks where g is not null or u is not null or t is not null');
    comNota = Number(r[0]?.n ?? 0);
    await sql('alter table tasks drop column if exists g, drop column if exists u, drop column if exists t');
  }
  await sql('insert into migracoes (nome) values ($1) on conflict (nome) do nothing', [MARCA_APAGAR_GUT]);
  return { jaExecutada: false, comNota };
}
