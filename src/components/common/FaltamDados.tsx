import type { ReactNode } from 'react';

/**
 * Painel lateral "Faltam dados": cada linha diz quantos registros não têm o
 * campo e leva a quem preenche. VERSÃO MÍNIMA — o estilo é da revisão visual.
 */
export interface ItemFaltaDado {
  rotulo: string;
  /** Quantos registros têm o campo preenchido. */
  preenchidos: number;
  total: number;
  /** Para onde a seta leva. Sem ela a linha é só leitura. */
  onAbrir?: () => void;
}

export function FaltamDados({
  itens, ajuda = 'Sem estes campos, parte da tela não consegue medir. Cada linha leva a quem preenche.', children,
}: { itens: ItemFaltaDado[]; ajuda?: ReactNode; children?: ReactNode }) {
  return (
    <aside className="faltam-dados" aria-label="Faltam dados">
      <div className="faltam-dados-titulo">Faltam dados</div>
      <p className="faltam-dados-ajuda">{ajuda}</p>
      <ul className="faltam-dados-lista">
        {itens.map(i => (
          <li key={i.rotulo} className="faltam-dados-item" data-completo={i.preenchidos >= i.total ? 'true' : undefined}>
            <span className="faltam-dados-rotulo">{i.rotulo}</span>
            <span className="faltam-dados-valor tabular">{i.preenchidos}/{i.total}</span>
            {i.onAbrir && i.preenchidos < i.total && (
              <button type="button" className="faltam-dados-ir" onClick={i.onAbrir} aria-label={`Abrir: ${i.rotulo}`}>→</button>
            )}
          </li>
        ))}
      </ul>
      {children}
    </aside>
  );
}
