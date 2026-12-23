import { useSyncExternalStore } from 'react';

/** A faixa da barra inferior — o mesmo corte de `rail.css` e `responsive.css`. */
const FAIXA_CELULAR = '(max-width: 760px)';

const consultar = () => (typeof window.matchMedia === 'function' ? window.matchMedia(FAIXA_CELULAR) : null);

function assinar(avisar: () => void) {
  const consulta = consultar();
  consulta?.addEventListener('change', avisar);
  return () => consulta?.removeEventListener('change', avisar);
}

/**
 * A tela tem a largura do celular? Só para o que o CSS não resolve: mudar um
 * elemento de lugar no DOM ou uma medida calculada. O resto é `@media`.
 */
export function useEstreito(): boolean {
  return useSyncExternalStore(assinar, () => consultar()?.matches ?? false, () => false);
}
