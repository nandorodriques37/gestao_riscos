import type { FormaMarco } from '../../lib/marcos';

/**
 * Quadradinho de marco. A forma carrega o estado, a cor só reforça:
 * cheio = entregue · meio (quadrado dentro do contorno) = em curso ·
 * vazado = não iniciado · triângulo laranja = atrasado · tracejado = cancelado.
 * Decorativo (`aria-hidden`): quem usa escreve o estado em texto ao lado.
 */
export function MarcoQuadrado({ forma, numero }: { forma: FormaMarco; numero?: number | string }) {
  return (
    <span className="marco-quad" data-forma={forma} aria-hidden="true">
      {numero != null && <span className="marco-quad-n tabular">{numero}</span>}
    </span>
  );
}
