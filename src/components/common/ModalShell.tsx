import { useEffect, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useBloqueioDeRolagem } from '../../hooks/useBloqueioDeRolagem';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

interface ModalShellProps {
  titulo: string;
  subtitulo?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Barra inferior. O botão de fechar do cabeçalho já existe sem ela. */
  rodape?: ReactNode;
  /** Mais largo para formulários de duas colunas. */
  largo?: boolean;
  /** Diálogo curto e centrado (confirmação), em vez da gaveta lateral. */
  compacto?: boolean;
  busy?: boolean;
  error?: string | null;
}

/**
 * Casca de modal com a mesma acessibilidade que o `EditModal` já implementava:
 * `role="dialog"`, foco inicial no primeiro campo, foco devolvido ao fechar,
 * Tab e Shift+Tab presos dentro do cartão, Esc fecha.
 *
 * O `EditModal` de risco NÃO foi migrado para cá de propósito: ele funciona,
 * tem regras próprias de rascunho e commit, e reescrevê-lo agora seria risco
 * sem retorno. Esta casca serve os formulários novos do portfólio.
 */
export function ModalShell({ titulo, subtitulo, onClose, children, rodape, largo, compacto, busy = false, error }: ModalShellProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  // No celular o cartão é uma folha colada na base; sem a trava, chegar ao fim
  // da rolagem dele passa o gesto para a página de trás.
  useBloqueioDeRolagem();

  // Quem abriu o diálogo, para devolver o foco ao fechar. Lido na renderização e
  // não no efeito: o campo que pede o foco ao nascer já o tem quando o efeito
  // roda, e "quem abriu" viraria o próprio campo — o foco caía no <body>.
  const [anterior] = useState(() => document.activeElement as HTMLElement | null);
  const primeiro = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // Um campo filho que já pediu o foco (formulário aberto PARA ele) o mantém: o efeito do
    // filho roda antes deste, e o primeiro focável do cartão é só o ×.
    const cartao = cardRef.current;
    if (cartao?.contains(document.activeElement)) primeiro.current = document.activeElement as HTMLElement;
    else (primeiro.current ?? cartao?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    return () => anterior?.focus?.();
  }, [anterior]);

  function handleKeyDown(e: KeyboardEvent) {
    // stopPropagation: um diálogo dentro de outro (a confirmação sobre o editor)
    // não pode entregar o Esc ao pai pela árvore do React, portal ou não.
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab' || !cardRef.current) return;
    const itens = Array.from(cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter(el => el.offsetParent !== null);
    if (itens.length === 0) return;
    const primeiro = itens[0];
    const ultimo = itens[itens.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  }

  // Fora da árvore da aba: `position: fixed` mede a viewport, mas qualquer
  // `transform`/`filter`/`contain` num ancestral o faz medir aquele ancestral —
  // e o diálogo nasce deslocado e cortado. Foi o que a animação de entrada de
  // `.tab-page` causava (a nota está em `styles/layout.css`). A causa foi
  // removida lá; o portal impede que a próxima propriedade de pintura que
  // alguém acrescentar a um contêiner de página reabra o mesmo buraco calado.
  return createPortal((
    <div className="modal-overlay" onClick={onClose}>
      <div
        ref={cardRef}
        className="modal-card"
        data-largo={largo || undefined}
        data-compact={compacto ? 'true' : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="modal-header">
          <div>
            <div className="modal-title">{titulo}</div>
            {subtitulo && <div className="modal-subtitle">{subtitulo}</div>}
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Fechar">×</button>
        </div>

        <div className="modal-body">{error && <div className="form-aviso" role="alert">{error}</div>}<fieldset className="modal-fields" disabled={busy}>{children}</fieldset></div>

        {rodape && <div className="modal-footer">{rodape}</div>}
      </div>
    </div>
  ), document.body);
}
