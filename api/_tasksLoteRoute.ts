import type { Sql } from './_db.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { neonSql } from './_tasksDb.js';
import { ensureTudo } from './_schema.js';
import { ErroOperacao } from './_operacoes.js';
import { autorDaRequisicao } from './_auditoria.js';
import { atualizarTarefasEmLote, converterObservacoes, ErroDoLote } from './_tasksLote.js';

// POST /api/tasks/lote — a seleção múltipla da aba Tarefas. Tudo ou nada.
// POST /api/tasks/converter-obs — Observações em "Quem aguarda" e "Origem".
export default async function handler(req: VercelRequest, res: VercelResponse, database?: Sql, operacao: 'lote' | 'converter-obs' = 'lote') {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Método não permitido' });
    return;
  }
  try {
    const sql = database ?? neonSql();
    await ensureTudo(sql);
    const body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
    const autor = autorDaRequisicao(req.headers as Record<string, unknown>);
    res.status(200).json(operacao === 'lote'
      ? await atualizarTarefasEmLote(sql, body, autor)
      : await converterObservacoes(sql, body, autor));
  } catch (err) {
    if (err instanceof ErroDoLote) { res.status(err.status).json({ error: err.message, code: err.code }); return; }
    if (err instanceof ErroOperacao) { res.status(err.status).json({ error: err.message }); return; }
    console.error('[api/tasks/lote]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro interno' });
  }
}
