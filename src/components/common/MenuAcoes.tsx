import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

export interface AcaoOcasional {
  rotulo: string;
  onClick: () => void;
  desabilitada?: boolean;
  /** O que a ação entrega, no `title`. */
  ajuda?: string;
}

export interface AcoesOcasionais {
  /** Nome do menu quando há duas ações ou mais. */
  rotulo?: string;
  acoes: AcaoOcasional[];
  /** O que está rodando agora ("Gerando backup…"); trava o botão até acabar. */
  ocupado?: string;
}

/**
 * O que se faz de vez em quando (exportar, imprimir, converter), no cabeçalho
 * da aba. Uma ação é o próprio botão; duas ou mais, um menu. No celular é
 * sempre "⋯", para dividir a primeira linha com o botão principal — as duas
 * formas ficam no DOM e o CSS decide.
 */
export function MenuAcoes({ rotulo = 'Mais ações', acoes, ocupado }: AcoesOcasionais) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);

  const itens = () => [...(painel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];

  useEffect(() => {
    if (!aberto) return;
    itens()[0]?.focus();
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  function fechar() {
    setAberto(false);
    gatilho.current?.focus();
  }

  function aoTeclar(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
    if (e.key === 'Tab') { setAberto(false); return; }
    const lista = itens();
    const atual = lista.indexOf(document.activeElement as HTMLButtonElement);
    const destino = e.key === 'ArrowDown' ? (atual + 1) % lista.length
      : e.key === 'ArrowUp' ? (atual - 1 + lista.length) % lista.length
        : e.key === 'Home' ? 0
          : e.key === 'End' ? lista.length - 1
            : null;
    if (destino === null) return;
    e.preventDefault();
    lista[destino]?.focus();
  }

  if (acoes.length === 0) return null;
  const unica = acoes.length === 1 ? acoes[0] : null;

  return (
    <div className="menu-acoes" ref={caixa} data-unica={unica ? 'true' : undefined}>
      {unica && (
        <button
          type="button" className="btn btn-ghost menu-acoes-direto"
          onClick={unica.onClick} disabled={unica.desabilitada} title={unica.ajuda}
        >
          {unica.rotulo}
        </button>
      )}
      <button
        ref={gatilho}
        type="button"
        className="btn btn-ghost menu-acoes-gatilho"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={ocupado ?? rotulo}
        disabled={Boolean(ocupado)}
        onClick={() => setAberto(v => !v)}
      >
        <span className="menu-acoes-rotulo">{ocupado ?? rotulo}</span>
        <span className="menu-acoes-tres" aria-hidden="true">⋯</span>
        <span className="seta-menu" aria-hidden="true" />
      </button>
      {aberto && (
        <div className="menu-acoes-painel" role="menu" aria-label={rotulo} ref={painel} onKeyDown={aoTeclar}>
          {acoes.map(a => (
            <button
              key={a.rotulo}
              type="button"
              role="menuitem"
              className="move-menu-item"
              disabled={a.desabilitada}
              title={a.ajuda}
              onClick={() => { fechar(); a.onClick(); }}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
