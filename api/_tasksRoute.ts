import type { Sql } from './_db.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  neonSql, ensureTasksSchema, listTasks, createTask, checarNovaTarefaLivre, TarefaInvalidaError,
} from './_tasksDb.js';

export default async function handler(req: VercelRequest, res: VercelResponse, database?: Sql) {
  try {
    const sql = database ?? neonSql();
    await ensureTasksSchema(sql);

    if (req.method === 'GET') {
      const tasks = await listTasks(sql);
      res.status(200).json(tasks);
      return;
    }

    if (req.method === 'POST') {
      const body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
      const livre = checarNovaTarefaLivre(body);
      if (livre) throw new TarefaInvalidaError(livre.code, livre.message);
      const created = await createTask(sql, body);
      res.status(201).json(created);
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Método não permitido' });
  } catch (err) {
    if (err instanceof TarefaInvalidaError) {
      res.status(422).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[api/tasks]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro interno' });
  }
}
