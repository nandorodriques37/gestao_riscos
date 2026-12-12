import { useCallback, useRef } from 'react';
import type { Task } from '../types';
import { fetchTasks, createTaskApi, patchTaskApi, deleteTaskApi, uploadTaskAttachmentApi, deleteTaskAttachmentApi } from '../lib/tasksApi';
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
  const { add, refresh } = c;
  refreshRef.current = refresh;
  const addTask = useCallback((data: Partial<Task> = {}) => add(data), [add]);
  const addAttachment = useCallback(async (id: string, file: File) => {
    await uploadTaskAttachmentApi(id, await prepareAttachment(file)); await refresh(); invalidarDados('tarefas');
  }, [refresh]);
  const removeAttachment = useCallback(async (id: string, anexoId: string) => {
    await deleteTaskAttachmentApi(id, anexoId); await refresh(); invalidarDados('tarefas');
  }, [refresh]);
  return { tasks: c.items, loading: c.loading, error: c.error, saveStatus: c.saveStatus,
    updateTaskById: c.update, saveTask: c.saveNow, addTask, deleteTaskById: c.remove, addAttachment, removeAttachment,
    refresh, flushPending: c.flushPending, clearError: c.clearError, hasPendingWrites: c.hasPendingWrites };
}
export type UseTasks = ReturnType<typeof useTasks>;
