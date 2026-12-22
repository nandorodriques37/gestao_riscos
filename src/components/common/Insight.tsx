import type { ReactNode } from 'react';

/**
 * A chamada "Comece por aqui": a conclusão da tela em uma frase, sobre o fundo
 * de alerta. Uma por aba, na vista que abre a aba, sempre logo abaixo do
 * cabeçalho (`faixa` do `CabecalhoAba`). Começa com verbo, leva em <b> o número
 * que sustenta a frase e termina na `acao` que resolve — que por isso sai de
 * qualquer outro ponto da tela.
 *
 * No celular a faixa inteira é o alvo do toque: o botão vira link no fim da
 * frase e a área dele cobre a faixa (primitives.css). Por isso a frase não
 * leva outro link dentro.
 */
export function Insight({ children, acao }: {
  children: ReactNode;
  acao?: { rotulo: string; onClick: () => void; desabilitada?: boolean; ajuda?: string };
}) {
  return (
    <div className="insight" role="note">
      <span className="insight-seta" aria-hidden="true">→</span>
      <span className="insight-frase">
        <b className="insight-rotulo">Comece por aqui:</b>{' '}
        {children}
      </span>{' '}
      {acao && (
        <button
          type="button" className="btn btn-ghost insight-acao"
          onClick={acao.onClick} disabled={acao.desabilitada} title={acao.ajuda}
        >
          {acao.rotulo}
        </button>
      )}
    </div>
  );
}
