import type { ReactNode } from 'react';

/**
 * Faixa de cabeçalho de um grupo numa lista agrupada: título, contagem e, à
 * direita, a ação em lote. VERSÃO MÍNIMA — a identidade visual da faixa é da
 * revisão de estilo; aqui só a estrutura e a assinatura.
 */
export interface FaixaGrupoProps {
  titulo: ReactNode;
  contagem: ReactNode;
  direita?: ReactNode;
  /** Cor semântica do grupo (token CSS, p. ex. `var(--tier-critico)`). */
  cor?: string;
  icone?: ReactNode;
}

export function FaixaGrupo({ titulo, contagem, direita, cor, icone }: FaixaGrupoProps) {
  return (
    <div className="faixa-grupo" style={cor ? { ['--faixa-cor' as string]: cor } : undefined}>
      {icone && <span className="faixa-grupo-icone" aria-hidden="true">{icone}</span>}
      <span className="faixa-grupo-titulo">{titulo}</span>
      <span className="faixa-grupo-contagem tabular">{contagem}</span>
      {direita && <span className="faixa-grupo-direita">{direita}</span>}
    </div>
  );
}
