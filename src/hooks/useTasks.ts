import { useCallback, useLayoutEffect, useRef } from 'react';
import type { Task } from '../types';
import { fetchTasks, createTaskApi, patchTaskApi, deleteTaskApi, uploadTaskAttachmentApi, deleteTaskAttachmentApi, atualizarTarefasEmLoteApi, converterObservacoesApi, type AcaoDoLote } from '../lib/tasksApi';
import { prepareAttachment } from '../lib/imageAttachments';
import { invalidarDados } from '../lib/dataSync';
import { useStoredCollection } from './useStoredCollection';
export type { SaveStatus as TaskSaveStatus } from './useStoredCollection';
const adapter = { source: 'tarefas' as const, cache: 'tasks.cache.v2', fetch: fetchTasks, create: createTaskApi, patch: patchTaskApi, remove: deleteTaskApi };
export function useTasks() {
  // Gravação com debounce que o servidor recusa com 422 (o Agora cheio) deixa a
  // edição otimista na tela: relê a lista para a tela voltar ao que o servidor
  // tem. `refresh` só existe depois do hook, daí a ref.
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const c = useStoredCollection(adapter, {
    onRefused: (_id, _local, err) => {
      if ((err as { status?: unknown } | null)?.status === 422) setTimeout(() => { void refreshRef.current(); }, 0);
    },
  });
  const { add, refresh, flushPending, accept } = c;
  refreshRef.current = refresh;
  const addTask = useCallback((data: Partial<Task> = {}) => add(data), [add]);
  const addAttachment = useCallback(async (id: string, file: File) => {
    await uploadTaskAttachmentApi(id, await prepareAttachment(file)); await refresh(); invalidarDados('tarefas');
  }, [refresh]);
  const removeAttachment = useCallback(async (id: string, anexoId: string) => {
    await deleteTaskAttachmentApi(id, anexoId); await refresh(); invalidarDados('tarefas');
  }, [refresh]);
  // Seleção múltipla. Esvazia a fila de gravação antes, para a versão mandada
  // ser a que o servidor tem. A chave segue a carga: repetir o mesmo lote
  // depois de uma queda de rede reaproveita a resposta. Recusa devolve a
  // mensagem do servidor; 409 relê a lista (a tela estava velha).
  const loteKeys = useRef(new Map<string, string>());
  const items = useRef(c.items);
  useLayoutEffect(() => { items.current = c.items; });
  const aplicarEmLote = useCallback(async (ids: readonly string[], acao: AcaoDoLote): Promise<string | null> => {
    if (!(await flushPending())) return 'Há uma gravação pendente que não passou. Tente de novo em instantes.';
    const versao = new Map(items.current.map(t => [t.id, t.version]));
    const itens = ids.filter(id => versao.has(id)).map(id => ({ id, version: versao.get(id) as number }));
    if (itens.length === 0) return 'As tarefas marcadas não estão mais na lista.';
    const fingerprint = JSON.stringify({ itens, acao });
    const chave = loteKeys.current.get(fingerprint) ?? crypto.randomUUID();
    loteKeys.current.set(fingerprint, chave);
    try {
      const r = await atualizarTarefasEmLoteApi({ chave, itens, acao });
      for (const t of r.tarefas) accept(t);
      loteKeys.current.delete(fingerprint);
      invalidarDados('tarefas');
      return null;
    } catch (err) {
      const status = (err as { status?: unknown } | null)?.status;
      if (typeof status === 'number' && status < 500) loteKeys.current.delete(fingerprint);
      if (status === 409 || status === 404) void refresh();
      return err instanceof Error && err.message ? err.message : 'Não foi possível aplicar às tarefas marcadas.';
    }
  }, [flushPending, accept, refresh]);
  // Conversão das Observações: mesma disciplina do lote (fila esvaziada antes,
  // chave pela carga, releitura no 409). Devolve quantas mudaram, ou o erro.
  const converterObservacoes = useCallback(async (itens: { id: string; version: number }[]): Promise<{ n: number } | { erro: string }> => {
    if (!(await flushPending())) return { erro: 'Há uma gravação pendente que não passou. Tente de novo em instantes.' };
    const fingerprint = JSON.stringify({ tipo: 'converter-obs', itens });
    const chave = loteKeys.current.get(fingerprint) ?? crypto.randomUUID();
    loteKeys.current.set(fingerprint, chave);
    try {
      const r = await converterObservacoesApi({ chave, itens });
      for (const t of r.tarefas) accept(t);
      loteKeys.current.delete(fingerprint);
      invalidarDados('tarefas');
      return { n: r.tarefas.length };
    } catch (err) {
      const status = (err as { status?: unknown } | null)?.status;
      if (typeof status === 'number' && status < 500) loteKeys.current.delete(fingerprint);
      if (status === 409 || status === 404) void refresh();
      return { erro: err instanceof Error && err.message ? err.message : 'Não foi possível converter as Observações.' };
    }
  }, [flushPending, accept, refresh]);
  return { tasks: c.items, loading: c.loading, error: c.error, saveStatus: c.saveStatus,
    updateTaskById: c.update, saveTask: c.saveNow, addTask, deleteTaskById: c.remove, addAttachment, removeAttachment,
    refresh, flushPending: c.flushPending, aplicarEmLote, converterObservacoes, clearError: c.clearError, hasPendingWrites: c.hasPendingWrites };
}
export type UseTasks = ReturnType<typeof useTasks>;
