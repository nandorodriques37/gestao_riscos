import { useLayoutEffect, type RefObject } from 'react';

/** Absorve o arredondamento: 1px a mais e a página ganha uma segunda rolagem. */
const FOLGA = 4;

/**
 * Escreve em `variavel`, no próprio elemento, quanto da janela NÃO é dele: o que
 * vem antes, os respiros da página (a barra de baixo do celular entra neles) e o
 * `pe`, quando há. Com `100dvh` menos isso, o Quadro e a Planilha terminam na
 * janela e quem rola é só o conteúdo deles.
 */
export function useSobraDaJanela(
  alvo: RefObject<HTMLElement | null>, variavel: `--${string}`, pe?: RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    const el = alvo.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const respiro = (seletor: string) => {
      const dono = el.closest(seletor);
      return dono ? parseFloat(getComputedStyle(dono).paddingBottom) || 0 : 0;
    };
    const medir = () => {
      const caixa = el.getBoundingClientRect();
      const abaixo = pe?.current ? pe.current.getBoundingClientRect().bottom - caixa.bottom : 0;
      const total = caixa.top + window.scrollY + abaixo + respiro('.tab-page') + respiro('.app-conteudo') + FOLGA;
      el.style.setProperty(variavel, `${Math.ceil(total)}px`);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(document.body);
    if (pe?.current) observador.observe(pe.current);
    return () => observador.disconnect();
  }, [alvo, variavel, pe]);
}
