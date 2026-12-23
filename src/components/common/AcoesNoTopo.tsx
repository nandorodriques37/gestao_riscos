import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useEstreito } from '../../hooks/useEstreito';

const LUGAR = 'acoes-do-topo';

/** O lugar dos botões da aba na barra do topo. Vazio e fora da vista em tela larga. */
export function LugarDasAcoes() {
  return <div className="header-acoes" id={LUGAR} />;
}

/**
 * Os botões de uma página: em tela larga, na própria página, dentro de
 * `className`; no celular, na barra do topo, ao lado do nome da aba. Eram uma
 * fileira só deles antes do primeiro dado, em toda aba.
 */
export function AcoesNoTopo({ className, children }: { className: string; children: ReactNode }) {
  const estreito = useEstreito();
  const [lugar, setLugar] = useState<HTMLElement | null>(null);
  // A barra do topo é irmã da página: só dá para achá-la depois de montada. E
  // antes de pintar, senão os botões piscam na página.
  useLayoutEffect(() => { setLugar(estreito ? document.getElementById(LUGAR) : null); }, [estreito]);
  return lugar ? createPortal(children, lugar) : <div className={className}>{children}</div>;
}
