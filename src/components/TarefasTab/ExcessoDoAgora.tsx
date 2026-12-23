import type { ReactNode } from 'react';
import { LIMITE_AGORA, type AcimaDoLimite } from '../../lib/filaTarefas';
import { useEscolherAgora } from './escolherAgora';

/** Quem passou das vagas do Agora: o número é o caminho para escolher as 3. */
export function PassouDoAgora({ pessoa, children }: { pessoa: AcimaDoLimite; children: ReactNode }) {
  const escolher = useEscolherAgora();
  return (
    <button
      type="button" className="link-ini"
      aria-label={`Escolher as ${LIMITE_AGORA} tarefas do Agora de ${pessoa.nome}, que tem ${pessoa.n}`}
      onClick={() => escolher?.(pessoa.id)}
    >
      {children}
    </button>
  );
}

/**
 * Quem passou, na faixa do Agora por fila: "Hugo 9 de 3 · Escolher 3" por pessoa.
 * `curto` é a coluna do Quadro: "acima de 3: Hugo 9 · Gabriel 4".
 */
export function ExcessoDoAgora({ excesso, curto = false }: { excesso: readonly AcimaDoLimite[]; curto?: boolean }) {
  if (excesso.length === 0) return null;
  if (!curto) {
    return (
      <span className="tf-excesso">
        {excesso.map(e => (
          <PassouDoAgora key={e.id} pessoa={e}>
            <span className="tf-passou">{e.nome} <span className="tabular">{e.n} de {LIMITE_AGORA}</span></span>
            <span className="tf-passou-verbo"> · Escolher {LIMITE_AGORA}</span>
          </PassouDoAgora>
        ))}
      </span>
    );
  }
  return (
    <span>
      acima de {LIMITE_AGORA}:{' '}
      {excesso.map((e, i) => (
        <span key={e.id}>
          {i > 0 && ' · '}
          <PassouDoAgora pessoa={e}>{e.nome} <span className="tabular">{e.n}</span></PassouDoAgora>
        </span>
      ))}
    </span>
  );
}
