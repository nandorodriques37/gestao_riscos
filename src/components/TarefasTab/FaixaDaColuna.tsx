import { useId, type ReactNode } from 'react';
import type { VagasAgora } from '../../lib/agrupamentoDono';
import { PassouDoAgora } from './ExcessoDoAgora';

/**
 * Uma fila dentro da coluna de uma pessoa: o nome recolhe, à direita vão as vagas
 * do Agora ou a contagem. É só leitura do arraste: soltar vale para a coluna.
 */
export function FaixaDaColuna({ nome, n, aberta, onAlternar, vagas, pessoa, children }: {
  nome: string;
  n: number;
  aberta: boolean;
  /** Ausente = não recolhe (recorte ligado, ou faixa vazia). */
  onAlternar?: () => void;
  vagas?: VagasAgora | null;
  pessoa: { id: string; nome: string };
  children: ReactNode;
}) {
  const id = useId();
  const ocupacao = vagas && `${vagas.ocupadas} de ${vagas.limite}`;
  return (
    <div className="kc-faixa" role="group" aria-label={`${nome} de ${pessoa.nome}`}>
      <div className="kc-faixa-topo" data-alerta={vagas?.excedido || undefined}>
        {onAlternar ? (
          <button type="button" className="kc-faixa-nome" aria-expanded={aberta} aria-controls={aberta ? id : undefined} onClick={onAlternar}>
            <span className="grupo-seta" aria-hidden="true">{aberta ? '▾' : '▸'}</span>{nome}
          </button>
        ) : <span className="kc-faixa-nome">{nome}</span>}
        <span className="kc-faixa-n tabular">
          {ocupacao ?? n}
          {vagas?.excedido && (
            <> · <PassouDoAgora pessoa={{ ...pessoa, n: vagas.ocupadas }}>Escolher {vagas.limite}</PassouDoAgora></>
          )}
        </span>
      </div>
      {aberta && n > 0 && <div className="kc-faixa-cards" id={id}>{children}</div>}
    </div>
  );
}
