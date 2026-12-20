import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Uma função de identidade fixa que sempre chama a versão mais recente de `fn`.
 *
 * Serve para passar handler a componente memoizado: os handlers da aba
 * Tarefas fecham sobre `tasks` e nascem a cada render, o que anulava o memo
 * das linhas. Com isto a linha só re-renderiza quando a PRÓPRIA tarefa muda,
 * e o clique continua vendo o estado atual (nada de closure velha).
 */
export function useEstavel<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => { ref.current = fn; });
  return useCallback((...args: A) => ref.current(...args), []);
}
