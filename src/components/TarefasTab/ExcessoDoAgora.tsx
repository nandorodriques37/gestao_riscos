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

/** "acima do limite de 3: Hugo Braga 9 · Gabriel 4", na faixa do Agora por fila. */
export function ExcessoDoAgora({ excesso, curto = false }: { excesso: readonly AcimaDoLimite[]; curto?: boolean }) {
  if (excesso.length === 0) return null;
  return (
    <span className="tf-excesso">
      acima {!curto && <span className="rol-unidade">do limite </span>}de {LIMITE_AGORA}:{' '}
      {excesso.map((e, i) => (
        <span key={e.id}>
          {i > 0 && ' · '}
          <PassouDoAgora pessoa={e}>{e.nome} <span className="tabular">{e.n}</span></PassouDoAgora>
        </span>
      ))}
    </span>
  );
}
