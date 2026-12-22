import { useId, type ReactNode } from 'react';
import { FaixaGrupo, type CorFaixa } from './FaixaGrupo';

/**
 * Um grupo de linhas numa lista: a faixa com o nome, a contagem e o resumo à
 * direita, e as linhas embaixo. A faixa inteira recolhe (o botão do nome se
 * estica sobre ela). Sem `onAlternar` ela é só título — é o caso da lista
 * filtrada, em que esconder o que a busca achou seria um segundo filtro.
 */
export function GrupoRecolhivel({ titulo, n, unidade, cor, icone, direita, aberto, onAlternar, children }: {
  titulo: string;
  n: number;
  /** Uma e várias: `['risco', 'riscos']`. No celular fica só para o leitor de tela. */
  unidade: readonly [string, string];
  cor?: CorFaixa;
  icone?: ReactNode;
  direita?: ReactNode;
  aberto: boolean;
  onAlternar?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="rol-grupo" role="group" aria-label={titulo}>
      <FaixaGrupo
        como="h2"
        className={onAlternar && 'grupo-faixa'}
        cor={cor}
        icone={icone}
        titulo={onAlternar ? (
          <button type="button" className="grupo-toggle" aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={onAlternar}>
            <span className="grupo-seta" aria-hidden="true">{aberto ? '▾' : '▸'}</span>
            {titulo}
          </button>
        ) : titulo}
        contagem={<>{n}<span className="rol-unidade"> {unidade[n === 1 ? 0 : 1]}</span></>}
        direita={direita}
      />
      {aberto && <div id={id}>{children}</div>}
    </div>
  );
}
