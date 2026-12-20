// Seleção múltipla da aba Tarefas: UMA ação (fila, dono, prazo ou concluir)
// sobre várias tarefas, numa transação só.
//
// Por que não N PATCHes: o limite do Agora é da pessoa, não da tarefa. Mandar
// quatro tarefas da Ana para o Agora uma por uma faria as três primeiras
// passarem e a quarta voltar 422 — a tela ficaria com um lote pela metade e
// uma mensagem que fala de uma tarefa só. Aqui a conta é do lote inteiro, antes
// de gravar qualquer linha: ou o Agora de todo mundo cabe, ou nada muda.
//
// Tudo ou nada também na concorrência: uma versão vencida (alguém editou a
// tarefa depois da última leitura da tela) desfaz o lote com 409.
import type { Sql } from './_db.js';
import { ErroOperacao, executarUmaVez } from './_operacoes.js';
import { LIMITE_AGORA, updateTaskById, type StoredTask } from './_tasksDb.js';
import { acoesRisco } from './_portfolioDb.js';
import { registrarAlteracao } from './_auditoria.js';
import { conversaoDaTarefa } from '../src/lib/camposDaObs.js';

/** Teto do lote: a maior tela de tarefas tem ~200 linhas. */
export const MAXIMO_DO_LOTE = 200;

export type AcaoDoLote =
  | { fila: 'agora' | 'proximo' | 'depois' }
  | { dono_id: string }
  | { prazo: string }
  | { status: 'Concluída' };

export interface PedidoLoteTarefas {
  chave: string;
  itens: { id: string; version: number }[];
  acao: AcaoDoLote;
}

export interface ResultadoLoteTarefas {
  tarefas: StoredTask[];
}

/** Recusa de regra do lote, com o código que a tela usa (422). */
export class ErroDoLote extends ErroOperacao {
  code: string;
  constructor(code: string, message: string, status = 422) {
    super(message, status);
    this.code = code;
  }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const FILAS = new Set(['agora', 'proximo', 'depois']);

function encerrada(status: unknown): boolean {
  const st = String(status ?? '').toUpperCase();
  return st.startsWith('CONCLU') || st.startsWith('CANCEL');
}

/** Uma ação só por lote, com valor válido. */
function lerAcao(bruta: unknown): AcaoDoLote {
  const a = (bruta ?? {}) as Record<string, unknown>;
  const chaves = Object.keys(a).filter(k => a[k] !== undefined);
  if (chaves.length !== 1) throw new ErroOperacao('Escolha uma ação para as tarefas marcadas.');
  const [campo] = chaves;
  const v = a[campo];
  if (campo === 'fila' && FILAS.has(String(v))) return { fila: v as 'agora' | 'proximo' | 'depois' };
  if (campo === 'dono_id' && typeof v === 'string' && v) return { dono_id: v };
  if (campo === 'prazo' && typeof v === 'string' && DATA.test(v) && Number(v.slice(0, 4)) >= 2000) return { prazo: v };
  if (campo === 'status' && v === 'Concluída') return { status: 'Concluída' };
  throw new ErroOperacao('Ação desconhecida para as tarefas marcadas.');
}

function lerItens(lista: unknown): { id: string; version: number }[] {
  if (!Array.isArray(lista) || lista.length === 0) throw new ErroOperacao('Marque ao menos uma tarefa.');
  if (lista.length > MAXIMO_DO_LOTE) throw new ErroOperacao(`Marque no máximo ${MAXIMO_DO_LOTE} tarefas por vez.`);
  const ids = new Set<string>();
  return lista.map(item => {
    const r = (item ?? {}) as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    if (!id || !Number.isInteger(r.version)) throw new ErroOperacao('Cada tarefa do lote precisa de id e versão.');
    if (ids.has(id)) throw new ErroOperacao('O lote repete uma tarefa.');
    ids.add(id);
    return { id, version: Number(r.version) };
  });
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export async function atualizarTarefasEmLote(sql: Sql, pedido: unknown, autor: string): Promise<ResultadoLoteTarefas> {
  const p = (pedido ?? {}) as Record<string, unknown>;
  const itens = lerItens(p.itens);
  const acao = lerAcao(p.acao);
  const normalizado = { tipo: 'tarefas-lote', itens, acao };

  return executarUmaVez(sql, String(p.chave ?? ''), normalizado, async tx => {
    // Ordem fixa por id: dois lotes que se cruzam travam na mesma sequência.
    const ordem = [...itens].sort((a, b) => a.id.localeCompare(b.id));
    const atuais = new Map<string, Record<string, unknown>>();
    for (const item of ordem) {
      const row = (await tx('select * from tasks where id = $1 for update', [item.id]))[0];
      if (!row) throw new ErroDoLote('nao_encontrada', 'Uma das tarefas marcadas não existe mais. Nada foi salvo.', 404);
      if (Number(row.version) !== item.version) {
        throw new ErroDoLote('conflito',
          `"${String(row.tarefa || 'Tarefa sem título')}" mudou depois que a lista foi lida. Nada foi salvo; confira e tente de novo.`, 409);
      }
      atuais.set(item.id, row);
    }

    if ('dono_id' in acao) {
      const pessoa = (await tx('select id, ativo from pessoas where id = $1', [acao.dono_id]))[0];
      if (!pessoa) throw new ErroDoLote('sem_dono', 'Essa pessoa não está mais no cadastro. Nada foi salvo.');
    }

    // O Agora conferido de uma vez: para cada pessoa, as abertas que ficam no
    // Agora depois do lote. Só barra quem o lote leva PARA o Agora — tirar do
    // Agora ou concluir nunca é recusado, mesmo com a pessoa acima do limite.
    const chegam = new Map<string, number>();
    let semDono = 0;
    for (const row of atuais.values()) {
      const fila = 'fila' in acao ? acao.fila : String(row.fila);
      const dono = 'dono_id' in acao ? acao.dono_id : (row.dono_id == null ? null : String(row.dono_id));
      const status = 'status' in acao ? acao.status : row.status;
      if (fila !== 'agora' || encerrada(status)) continue;
      const mudou = ('fila' in acao && row.fila !== 'agora') || ('dono_id' in acao && row.dono_id !== acao.dono_id);
      if (!mudou) continue;
      if (!dono) { semDono += 1; continue; }
      chegam.set(dono, (chegam.get(dono) ?? 0) + 1);
    }
    if (semDono > 0) {
      throw new ErroDoLote('sem_dono',
        `${plural(semDono, 'tarefa marcada não tem', 'tarefas marcadas não têm')} dono: sem dono não entra no Agora. Nada foi salvo.`);
    }
    for (const [dono, n] of [...chegam].sort(([a], [b]) => a.localeCompare(b))) {
      const fora = [...atuais.keys()];
      const ja = Number((await tx(
        `select count(*)::int as n from tasks
          where dono_id = $1 and fila = 'agora' and not (id = any($2::uuid[]))
            and upper(status) not like 'CONCLU%' and upper(status) not like 'CANCEL%'`,
        [dono, fora],
      ))[0]?.n ?? 0);
      // As marcadas que já estavam no Agora dessa pessoa e lá continuam.
      const ficam = [...atuais.values()].filter(r => {
        const filaDepois = 'fila' in acao ? acao.fila : String(r.fila);
        const donoDepois = 'dono_id' in acao ? acao.dono_id : r.dono_id;
        const jaEstava = r.fila === 'agora' && r.dono_id === dono;
        return jaEstava && filaDepois === 'agora' && donoDepois === dono && !encerrada('status' in acao ? acao.status : r.status);
      }).length;
      const total = ja + ficam + n;
      if (total > LIMITE_AGORA) {
        const nome = String((await tx('select nome from pessoas where id = $1', [dono]))[0]?.nome ?? 'dessa pessoa');
        throw new ErroDoLote('limite_agora',
          `O Agora de ${nome} ficaria com ${total} de ${LIMITE_AGORA}. Nada foi salvo; marque menos tarefas dela ou libere uma vaga.`);
      }
    }

    const saida: StoredTask[] = [];
    for (const item of ordem) {
      const antes = await acoesRisco.byId(tx, item.id);
      const r = await updateTaskById(tx, item.id, acao, item.version);
      if (r.status === 'invalid') throw new ErroDoLote(r.code, `${r.message} Nada foi salvo.`);
      if (r.status === 'not_found') throw new ErroDoLote('nao_encontrada', 'Uma das tarefas marcadas não existe mais. Nada foi salvo.', 404);
      if (r.status === 'conflict') throw new ErroDoLote('conflito', 'Uma das tarefas mudou no meio do lote. Nada foi salvo.', 409);
      // Mitigação vai à trilha como pelo PATCH de uma (`_taskRoute.ts`).
      if (antes) {
        const depois = await acoesRisco.byId(tx, item.id);
        if (depois) await registrarAlteracao(tx, 'acoes_risco', antes, { ...depois }, autor);
      }
      saida.push(r.task);
    }
    // Na ordem em que a tela mandou.
    const pos = new Map(itens.map((it, i) => [it.id, i]));
    return { tarefas: saida.sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0)) };
  });
}

/**
 * Conversão das Observações em "Quem aguarda" e "Origem" (Lote E).
 *
 * A tela mostra a prévia e manda só id + versão das tarefas que a pessoa
 * deixou marcadas; o servidor recalcula o patch sobre a observação QUE ELE
 * TEM, com a mesma função da prévia (`conversaoDaTarefa`). Versão diferente =
 * a observação pode ter mudado desde a prévia: 409 e nada grava. Campo já
 * preenchido nunca é sobrescrito, e as Observações ficam como estavam.
 */
export async function converterObservacoes(sql: Sql, pedido: unknown, autor: string): Promise<ResultadoLoteTarefas> {
  const p = (pedido ?? {}) as Record<string, unknown>;
  const itens = lerItens(p.itens);
  return executarUmaVez(sql, String(p.chave ?? ''), { tipo: 'converter-obs', itens }, async tx => {
    const saida: StoredTask[] = [];
    for (const item of [...itens].sort((a, b) => a.id.localeCompare(b.id))) {
      const row = (await tx('select * from tasks where id = $1 for update', [item.id]))[0];
      if (!row) throw new ErroDoLote('nao_encontrada', 'Uma das tarefas da prévia não existe mais. Nada foi salvo.', 404);
      if (Number(row.version) !== item.version) {
        throw new ErroDoLote('conflito',
          `"${String(row.tarefa || 'Tarefa sem título')}" mudou depois da prévia. Nada foi salvo; abra a prévia de novo.`, 409);
      }
      const patch = conversaoDaTarefa({
        id: item.id, version: item.version, obs: String(row.obs ?? ''),
        quem_aguarda: String(row.quem_aguarda ?? ''), origem: String(row.origem ?? ''),
      });
      if (!patch) continue;
      const antes = await acoesRisco.byId(tx, item.id);
      const r = await updateTaskById(tx, item.id, patch, item.version);
      if (r.status !== 'ok') throw new ErroDoLote('conflito', 'Uma das tarefas mudou no meio da conversão. Nada foi salvo.', 409);
      if (antes) {
        const depois = await acoesRisco.byId(tx, item.id);
        if (depois) await registrarAlteracao(tx, 'acoes_risco', antes, { ...depois }, autor);
      }
      saida.push(r.task);
    }
    return { tarefas: saida };
  });
}
