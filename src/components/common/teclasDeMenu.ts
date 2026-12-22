import type { KeyboardEvent } from 'react';

/** Os itens de um `role="menu"` que podem receber o foco. */
export function itensDoMenu(painel: HTMLElement | null): HTMLButtonElement[] {
  return [...(painel?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
}

/** Setas, Home e End andam pelos itens, dando a volta. */
export function andarNoMenu(e: KeyboardEvent, painel: HTMLElement | null): void {
  const itens = itensDoMenu(painel);
  const atual = itens.indexOf(document.activeElement as HTMLButtonElement);
  const destino = e.key === 'ArrowDown' ? (atual + 1) % itens.length
    : e.key === 'ArrowUp' ? (atual - 1 + itens.length) % itens.length
      : e.key === 'Home' ? 0
        : e.key === 'End' ? itens.length - 1
          : null;
  if (destino === null) return;
  e.preventDefault();
  itens[destino]?.focus();
}
