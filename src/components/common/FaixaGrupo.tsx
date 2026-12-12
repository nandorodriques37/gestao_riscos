import type { CSSProperties, ReactNode } from 'react';

/**
 * Faixa de grupo: o cabeçalho de uma seção dentro de uma lista ("Evolução na
 * Maturidade Ferramental · 13 ativas", "Onde a cadeia quebra · 94"). Fundo
 * cinza-azulado (chip), borda, barra lateral de 4px na cor do estado, ícone
 * redondo à esquerda, nome em Bricolage 18px e a contagem em pílula.
 *
 * `cor` é a cor do ESTADO da faixa — um token (`'alerta'`, `'objetivo'`, ...) e
 * não um hex: a barra, e o ícone padrão, leem `var(--...)`. Sem `cor`, a barra
 * é o petróleo. A faixa nunca é o único jeito de saber o estado: o nome e a
 * contagem estão escritos.
 *
 * Reutilizável: a Tarefas (grupo por responsável) e a Iniciativas (grupo por
 * objetivo) usam a mesma peça, e por isso ela mora em `common/`.
 */
export type CorFaixa = 'petroleo' | 'alerta' | 'objetivo' | 'iniciativa' | 'risco' | 'trabalho';

const VAR_DA_COR: Record<CorFaixa, string> = {
  petroleo: 'var(--brand-core)',
  alerta: 'var(--alerta)',
  objetivo: 'var(--camada-objetivo)',
  iniciativa: 'var(--camada-iniciativa)',
  risco: 'var(--camada-risco)',
  trabalho: 'var(--camada-trabalho)',
};

export interface FaixaGrupoProps {
  titulo: ReactNode;
  /** Número ou texto curto na pílula: `13`, `'13 ativas · 7 nesta visão'`. */
  contagem?: ReactNode;
  /** Conteúdo alinhado à direita (botão de recolher, apoio, tipo). */
  direita?: ReactNode;
  cor?: CorFaixa;
  /** Glifo dentro do círculo; sem ele, um círculo cheio na cor do estado. */
  icone?: ReactNode;
  /** Quando a faixa é o cabeçalho de uma região, o nível de título dela. */
  como?: 'div' | 'h2' | 'h3';
  className?: string;
}

export function FaixaGrupo({
  titulo, contagem, direita, cor = 'petroleo', icone, como: Tag = 'div', className,
}: FaixaGrupoProps) {
  const estilo = { '--faixa-cor': VAR_DA_COR[cor] } as CSSProperties;
  return (
    <div className={className ? `faixa-grupo ${className}` : 'faixa-grupo'} data-cor={cor} style={estilo}>
      <span className="faixa-grupo-esq">
        <span className="faixa-grupo-icone" aria-hidden="true">
          {icone ?? <span className="faixa-grupo-ponto" />}
        </span>
        <Tag className="faixa-grupo-titulo">{titulo}</Tag>
        {contagem != null && <span className="faixa-grupo-contagem tabular">{contagem}</span>}
      </span>
      {direita != null && <span className="faixa-grupo-dir">{direita}</span>}
    </div>
  );
}
