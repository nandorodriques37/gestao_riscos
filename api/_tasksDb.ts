// Camada de acesso a dados da Gestão de Tarefas (Matriz GUT) — independente
// de `_db.ts` (riscos). Mesmo padrão: toda a lógica SQL fica aqui,
// parametrizada por um executor `Sql` para ser testável e portável.
import { INITIAL_TASKS } from './_tasksSeed.js';
import type { Task, TaskAttachment, StoredTask } from '../src/types.js';
import { neonSql, deveSemear, type Sql, type OpcoesSchema } from './_db.js';
import { ensureAttachmentsSchema, listAttachments, attachmentsByTask } from './_attachmentsDb.js';
import { ensureColunasDeVinculo, sincronizarResumoDoPlano } from './_trabalhoDb.js';
import { toDateISO } from './_table.js';

/** Vagas do Agora por pessoa. Espelha `LIMITE_AGORA` de `src/lib/filaTarefas.ts`. */
export const LIMITE_AGORA = 3;
const FILAS = new Set(['agora', 'proximo', 'depois']);

export { neonSql };
export type { Sql };

// `StoredTask` vem do front e não é redeclarada aqui: eram duas definições da
// mesma coisa, e a cópia local ficou para trás quando a tarefa ganhou vínculo.
export type { StoredTask };

/** Resultado de uma tentativa de atualização com checagem de concorrência otimista. */
export type TaskUpdateOutcome =
  | { status: 'ok'; task: StoredTask }
  /** O Agora da pessoa já está cheio, ou a fila não existe. Nada foi gravado. */
  | { status: 'invalid'; code: 'limite_agora' | 'sem_dono' | 'fila_invalida' | 'sem_titulo' | 'sem_prazo'; message: string }
  | { status: 'conflict'; task: StoredTask }
  | { status: 'not_found' };

/** Campos editáveis da tarefa (na ordem das colunas da tabela). */
export const TASK_FIELDS = [
  'tipo', 'tarefa', 'detalhes', 'status', 'responsavel', 'obs', 'prazo',
  // `dono_id` é gravável; `risco_id` e `iniciativa_id` NÃO são. A diferença é
  // que dono é decisão do quadro — quem toca a entrega —, e vínculo é decisão
  // do plano de ação do risco.
  'dono_id',
  // Fila de execução (Agora · Próximo · Depois). Substitui a nota GUT: as
  // colunas físicas tasks.g/u/t continuam no banco (serão apagadas à parte),
  // mas ninguém mais lê nem escreve nelas.
  'fila',
  // Quem espera a entrega e de onde ela veio — texto livre (Lote E).
  'quem_aguarda', 'origem',
] as const;

type TaskField = (typeof TASK_FIELDS)[number];

const DATE_FIELDS = new Set<TaskField>(['prazo']);
const UUID_FIELDS = new Set<TaskField>(['dono_id']);
const FIELD_SET = new Set<string>(TASK_FIELDS);

function toIsoInstante(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function rowToTask(row: Record<string, unknown>, anexos: TaskAttachment[] = []): StoredTask {
  return {
    id: String(row.id),
    tipo: (row.tipo as string) ?? '',
    tarefa: (row.tarefa as string) ?? '',
    detalhes: (row.detalhes as string) ?? '',
    status: (row.status as string) ?? '',
    responsavel: (row.responsavel as string) ?? '',
    obs: (row.obs as string) ?? '',
    prazo: toDateISO(row.prazo),
    fila: FILAS.has(String(row.fila)) ? (String(row.fila) as StoredTask['fila']) : 'depois',
    dono_id: row.dono_id == null ? null : String(row.dono_id),
    // Só leitura: quem grava é o servidor, quando a fila muda.
    fila_desde: toIsoInstante(row.fila_desde),
    quem_aguarda: (row.quem_aguarda as string) ?? '',
    origem: (row.origem as string) ?? '',
    // Vínculo: só leitura por aqui. Quem edita é o plano de ação do risco, e
    // deixar de fora da allowlist é o que impede o quadro de desvincular uma
    // mitigação sem querer — inclusive por um PATCH que mande o objeto inteiro.
    risco_id: row.risco_id == null ? null : String(row.risco_id),
    iniciativa_id: row.iniciativa_id == null ? null : String(row.iniciativa_id),
    triagem: (row.triagem as string) ?? '',
    indicador_sucesso: (row.indicador_sucesso as string) ?? '',
    version: Number(row.version ?? 1),
    anexos,
  };
}

/**
 * Completa uma linha de `tasks` com os metadados dos seus anexos. Toda resposta
 * de tarefa passa por aqui: o front substitui a tarefa inteira pelo que volta
 * do servidor, então uma resposta sem `anexos` apagaria as imagens da tela até
 * o próximo polling.
 */
async function rowWithAnexos(sql: Sql, row: Record<string, unknown>): Promise<StoredTask> {
  return rowToTask(row, await listAttachments(sql, String(row.id)));
}

function fieldValue(rec: Partial<Task>, field: TaskField): unknown {
  const v = rec[field];
  if (DATE_FIELDS.has(field) || UUID_FIELDS.has(field)) {
    return v == null || v === '' ? null : v;
  }
  if (field === 'fila') return FILAS.has(String(v)) ? v : 'depois';
  return v ?? '';
}

type Invalida = Extract<TaskUpdateOutcome, { status: 'invalid' }>;

/**
 * Regra do Agora: só com dono, e no máximo `LIMITE_AGORA` abertas por pessoa.
 * Mora no servidor porque duas abas abertas ao mesmo tempo passariam do limite
 * se só a tela conferisse. Só confere o que vai ficar no Agora; concluída e
 * cancelada liberam a vaga.
 */
async function checarAgora(
  sql: Sql, idDaTarefa: string | null, fila: unknown, donoId: unknown, status: unknown,
): Promise<Invalida | null> {
  if (fila !== undefined && fila !== null && !FILAS.has(String(fila))) {
    return { status: 'invalid', code: 'fila_invalida', message: 'Fila desconhecida.' };
  }
  if (fila !== 'agora') return null;
  const st = String(status ?? '').toUpperCase();
  if (st.startsWith('CONCLU') || st.startsWith('CANCEL')) return null;
  if (!donoId) {
    return { status: 'invalid', code: 'sem_dono', message: 'Tarefa sem dono não entra no Agora.' };
  }
  const rows = await sql(
    `select count(*)::int as n from tasks
      where dono_id = $1 and fila = 'agora' and id <> coalesce($2::uuid, '00000000-0000-0000-0000-000000000000')
        and upper(status) not like 'CONCLU%' and upper(status) not like 'CANCEL%'`,
    [donoId, idDaTarefa],
  );
  if (Number(rows[0]?.n ?? 0) >= LIMITE_AGORA) {
    return {
      status: 'invalid', code: 'limite_agora',
      message: `O Agora dessa pessoa já tem ${LIMITE_AGORA} tarefas. Conclua ou passe uma para o Próximo.`,
    };
  }
  return null;
}

export async function ensureTasksSchema(sql: Sql, opts: OpcoesSchema = {}): Promise<void> {
  await sql(`
    create table if not exists tasks (
      id          uuid primary key default gen_random_uuid(),
      position    integer not null default 0,
      tipo        text not null default '',
      tarefa      text not null default '',
      detalhes    text not null default '',
      g           numeric,
      u           numeric,
      t           numeric,
      status      text not null default '',
      responsavel text not null default '',
      obs         text not null default '',
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now(),
      version     integer not null default 1
    )
  `);
  await ensureAttachmentsSchema(sql);
  // Tarefa e mitigação são a mesma tabela: as colunas de vínculo entram aqui,
  // sem as chaves estrangeiras, para esta função continuar podendo rodar antes
  // de `risk_records`, `pessoas` e `iniciativas` existirem. As referências
  // entram em `ensureVinculosFK`, na rota que já garante as três.
  await ensureColunasDeVinculo(sql);
  const rows = await sql('select count(*)::int as count from tasks');
  const count = Number(rows[0]?.count ?? 0);
  if (count > 0) return;

  if (!deveSemear(opts)) {
    console.warn('[db] tasks está vazia e a semeadura não está autorizada.');
    return;
  }
  console.log(`[db] tabela tasks vazia — populando com ${INITIAL_TASKS.length} tarefas iniciais`);
  await seed(sql);
}

/** Insere as tarefas iniciais preservando a ordem original. */
async function seed(sql: Sql): Promise<void> {
  if (INITIAL_TASKS.length === 0) return;
  const cols = ['position', ...TASK_FIELDS];
  const params: unknown[] = [];
  const valueRows = INITIAL_TASKS.map((rec, i) => {
    const rowParams = [i, ...TASK_FIELDS.map(f => fieldValue(rec, f))];
    const placeholders = rowParams.map(p => `$${params.push(p)}`);
    return `(${placeholders.join(', ')})`;
  });
  const text = `insert into tasks (${cols.join(', ')}) values ${valueRows.join(', ')}`;
  await sql(text, params);
}

/**
 * Todo o trabalho do quadro — tarefa livre e mitigação de risco na mesma lista,
 * distinguidas por `risco_id`. Foram duas listas até a unificação; o filtro que
 * escondia as mitigações saiu quando o cartão aprendeu a mostrar o vínculo.
 */
export async function listTasks(sql: Sql): Promise<StoredTask[]> {
  const rows = await sql('select * from tasks order by position asc, created_at asc');
  // Duas consultas para a lista toda — não uma por tarefa.
  const byTask = await attachmentsByTask(sql);
  return rows.map(row => rowToTask(row, byTask.get(String(row.id)) ?? []));
}

/** Recusa de regra (Agora cheio, tarefa sem dono). A rota devolve 422. */
export class TarefaInvalidaError extends Error {
  code: Invalida['code'];
  constructor(code: Invalida['code'], message: string) {
    super(message);
    this.name = 'TarefaInvalidaError';
    this.code = code;
  }
}

/**
 * Tarefa nova pelo app exige título, dono e prazo — a mesma regra de
 * `validarNovaTarefa`, que até aqui só existia na tela: sem dono ninguém
 * responde, sem prazo ela nunca atrasa. `POST /api/tasks` só cria tarefa LIVRE
 * (`risco_id` e `triagem` não são graváveis por aqui): mitigação e rotina
 * nascem no plano de ação do risco, com as regras dele.
 *
 * Fica na ROTA de criação, não em `createTask`: a semeadura, a cópia da
 * unificação e os testes de esquema criam linhas por outros caminhos, e a regra
 * é sobre o pedido de quem usa o app.
 */
export function checarNovaTarefaLivre(data: Partial<Task>): Invalida | null {
  if (!String(data.tarefa ?? '').trim()) {
    return { status: 'invalid', code: 'sem_titulo', message: 'Diga o que precisa ser feito.' };
  }
  if (!data.dono_id) {
    return { status: 'invalid', code: 'sem_dono', message: 'Tarefa nova precisa de dono: escolha quem responde por ela.' };
  }
  if (!data.prazo) {
    return { status: 'invalid', code: 'sem_prazo', message: 'Tarefa nova precisa de prazo combinado.' };
  }
  return null;
}

export async function createTask(sql: Sql, data: Partial<Task>): Promise<StoredTask> {
  const invalida = await checarAgora(sql, null, data.fila, data.dono_id, data.status);
  if (invalida) throw new TarefaInvalidaError(invalida.code, invalida.message);
  const cols = [...TASK_FIELDS];
  const params = TASK_FIELDS.map(f => fieldValue(data, f));
  const ph = params.map((_, i) => `$${i + 1}`);
  const text = `
    insert into tasks (position, ${cols.join(', ')})
    values ((select coalesce(max(position), -1) + 1 from tasks), ${ph.join(', ')})
    returning *`;
  const rows = await sql(text, params);
  return rowToTask(rows[0]);  // tarefa recém-criada nunca tem anexo
}

/**
 * Atualiza uma tarefa. Se `expectedVersion` for informado, a gravação só é
 * aplicada se a versão no banco ainda for essa (concorrência otimista) — evita
 * que a edição de um usuário sobrescreva silenciosamente a de outro no mesmo
 * campo. Sem `expectedVersion`, atualiza incondicionalmente (compatibilidade).
 */
export async function updateTaskById(
  sql: Sql, id: string, patch: Partial<Task>, expectedVersion?: number,
): Promise<TaskUpdateOutcome> {
  const entries = Object.entries(patch).filter(([k]) => FIELD_SET.has(k));
  if (entries.length === 0) {
    const rows = await sql('select * from tasks where id = $1', [id]);
    return rows[0] ? { status: 'ok', task: await rowWithAnexos(sql, rows[0]) } : { status: 'not_found' };
  }
  // A regra do Agora olha o estado que a tarefa TERÁ: um PATCH que só troca o
  // dono de uma tarefa que já está no Agora também pode estourar o limite.
  if ('fila' in patch || 'dono_id' in patch || 'status' in patch) {
    const atual = (await sql('select fila, dono_id, status from tasks where id = $1', [id]))[0];
    if (atual) {
      const fila = 'fila' in patch ? patch.fila : atual.fila;
      const dono = 'dono_id' in patch ? patch.dono_id : atual.dono_id;
      const status = 'status' in patch ? patch.status : atual.status;
      // Só barra o que mudou para pior: tarefa que já estava no Agora e não
      // mexeu em fila nem dono continua editável mesmo com o Agora lotado.
      const mudou = 'fila' in patch || 'dono_id' in patch
        || (status !== atual.status && fila === 'agora');
      if (mudou) {
        const invalida = await checarAgora(sql, id, fila, dono, status);
        if (invalida) return invalida;
      }
    }
  }
  const params: unknown[] = [];
  const sets = entries.map(([k, v]) => {
    params.push(fieldValue({ [k]: v } as Partial<Task>, k as TaskField));
    return `${k} = $${params.length}`;
  });
  // Trocar de fila zera o relógio do "há N dias"; regravar a mesma, não.
  // No SET, `fila` à direita é o valor de antes.
  if ('fila' in patch) {
    const i = entries.findIndex(([k]) => k === 'fila');
    sets.push(`fila_desde = case when fila is distinct from $${i + 1} then now() else fila_desde end`);
  }
  sets.push('updated_at = now()', 'version = version + 1');
  params.push(id);
  let text = `update tasks set ${sets.join(', ')} where id = $${params.length}`;
  if (expectedVersion != null) {
    params.push(expectedVersion);
    text += ` and version = $${params.length}`;
  }
  text += ' returning *';
  const rows = await sql(text, params);
  if (rows[0]) {
    // Renomear ou cancelar uma mitigação pelo quadro muda o resumo do plano no
    // risco. Fica aqui, e não na rota, para nenhuma tela precisar lembrar.
    await sincronizarResumoDoPlano(sql, rows[0].risco_id == null ? null : String(rows[0].risco_id));
    return { status: 'ok', task: await rowWithAnexos(sql, rows[0]) };
  }

  // Nenhuma linha batida: distingue "não existe" de "existe, mas a versão mudou".
  const current = await sql('select * from tasks where id = $1', [id]);
  if (!current[0]) return { status: 'not_found' };
  return { status: 'conflict', task: await rowWithAnexos(sql, current[0]) };
}

export async function deleteTaskById(sql: Sql, id: string): Promise<boolean> {
  // `returning risco_id`: depois do delete não há mais de onde descobrir qual
  // risco acabou de perder uma ação do plano.
  const rows = await sql('delete from tasks where id = $1 returning risco_id', [id]);
  if (rows.length === 0) return false;
  await sincronizarResumoDoPlano(sql, rows[0].risco_id == null ? null : String(rows[0].risco_id));
  return true;
}
