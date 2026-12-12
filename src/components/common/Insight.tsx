import type { ReactNode } from 'react';

/**
 * A chamada "Comece por aqui": a conclusão da tela em uma frase, sobre o fundo
 * de alerta, com a seta. Uma por tela, no máximo — é o "então o quê" do dado,
 * não um segundo título. O número que sustenta a frase vai em <b>.
 *
 * Mantém o `role="note"`; o rótulo e a seta fazem parte do componente, então
 * quem o usa só escreve a frase.
 */
export function Insight({ children, rotulo = 'Comece por aqui:' }: { children: ReactNode; rotulo?: string | null }) {
  return (
    <div className="insight" role="note">
      <span className="insight-seta" aria-hidden="true">→</span>
      <span>
        {rotulo && <><b className="insight-rotulo">{rotulo}</b>{' '}</>}
        {children}
      </span>
    </div>
  );
}
