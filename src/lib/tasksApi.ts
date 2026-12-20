import type { Task, StoredTask, TaskAttachment } from '../types';
import type { PreparedAttachment } from './imageAttachments';
import { cabecalhosDeEscrita } from './autor';

const BASE = '/api';

/** Outra pessoa alterou a tarefa entre a leitura e a gravação (concorrência otimista). */
export class TaskConflictError extends Error {
  current: StoredTask;
  constructor(current: StoredTask) {
    super('Esta tarefa foi alterada por outra pessoa enquanto você editava.');
    this.name = 'TaskConflictError';
    this.current = current;
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // corpo não-JSON — mantém a mensagem padrão
    }
    // `status` deixa `isDefinitiveError` separar o 4xx que repetir não resolve
    // (o 422 do limite do Agora) da falha de rede, que merece nova tentativa.
    throw Object.assign(new Error(msg), { status: res.status });
  }
  return res.json() as Promise<T>;
}

export async function fetchTasks(): Promise<StoredTask[]> {
  return parse(await fetch(`${BASE}/tasks`));
}

export async function createTaskApi(task: Partial<Task> = {}): Promise<StoredTask> {
  return parse(await fetch(`${BASE}/tasks`, {
    method: 'POST',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify(task),
  }));
}

export async function patchTaskApi(id: string, patch: Partial<Task>, expectedVersion?: number): Promise<StoredTask> {
  const res = await fetch(`${BASE}/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify({ ...patch, expectedVersion }),
  });
  if (res.status === 409) throw new TaskConflictError(await res.json());
  return parse(res);
}

export async function deleteTaskApi(id: string): Promise<void> {
  await parse(await fetch(`${BASE}/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: cabecalhosDeEscrita(),
  }));
}

// ---------- Lote (seleção múltipla) ----------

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

/**
 * Uma ação sobre várias tarefas, numa transação no servidor. O limite do Agora
 * é conferido no lote inteiro; recusa (422), versão vencida (409) ou tarefa
 * sumida (404) não gravam nada. O erro sobe com `status` e a mensagem dele.
 */
export async function atualizarTarefasEmLoteApi(pedido: PedidoLoteTarefas): Promise<{ tarefas: StoredTask[] }> {
  return parse(await fetch(`${BASE}/tasks/lote`, {
    method: 'POST',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify(pedido),
  }));
}

/**
 * Preenche "Quem aguarda" e "Origem" a partir das Observações das tarefas da
 * prévia. O servidor recalcula sobre a observação que tem; versão diferente
 * devolve 409 e nada grava.
 */
export async function converterObservacoesApi(pedido: { chave: string; itens: { id: string; version: number }[] }): Promise<{ tarefas: StoredTask[] }> {
  return parse(await fetch(`${BASE}/tasks/converter-obs`, {
    method: 'POST',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify(pedido),
  }));
}

// ---------- Anexos de imagem ----------

function anexosBase(taskId: string): string {
  return `${BASE}/tasks/${encodeURIComponent(taskId)}/anexos`;
}

/**
 * URL dos bytes da imagem — vai direto no `src` de um `<img>`. Servida com
 * cache imutável, então a mesma miniatura só é baixada uma vez.
 */
export function taskAttachmentUrl(taskId: string, anexoId: string): string {
  return `${anexosBase(taskId)}/${encodeURIComponent(anexoId)}`;
}

export async function uploadTaskAttachmentApi(taskId: string, anexo: PreparedAttachment): Promise<TaskAttachment> {
  // Só o que a API grava: as dimensões do preparo são da tela, não do anexo.
  const { nome, mime, dados } = anexo;
  return parse(await fetch(anexosBase(taskId), {
    method: 'POST',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify({ nome, mime, dados }),
  }));
}

export async function deleteTaskAttachmentApi(taskId: string, anexoId: string): Promise<void> {
  await parse(await fetch(taskAttachmentUrl(taskId, anexoId), {
    method: 'DELETE',
    headers: cabecalhosDeEscrita(),
  }));
}
