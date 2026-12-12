import type { UsePortfolio } from '../../hooks/usePortfolio';
import { routeHash } from '../../lib/navigation';
import { plural } from '../../lib/portfolioLabels';
import { contagemDaTriagem } from '../../lib/triagem';

/**
 * Faixa no topo da aba Tarefas: o plano antigo ainda tem item esperando
 * destino. Só existe quando há item novo — com a fila zerada a Triagem sai do
 * menu e esta faixa não renderiza nada. "Classificar" leva à própria aba, que
 * continua acessível por link direto (`#tab=triagem`).
 */
export function FaixaTriagem({ pf }: { pf: Pick<UsePortfolio, 'portfolio'> }) {
  const { naFila, promocoesPendentes } = contagemDaTriagem(pf.portfolio.acoes_risco);
  if (naFila === 0 && promocoesPendentes === 0) return null;

  return (
    <div className="faixa-triagem" role="status">
      <span className="faixa-triagem-texto">
        {naFila > 0 && (
          <>
            <b className="tabular">{plural(naFila, 'item do plano antigo espera', 'itens do plano antigo esperam')}</b>
            {' destino: ação, iniciativa ou rotina.'}
          </>
        )}
        {naFila > 0 && promocoesPendentes > 0 && ' '}
        {promocoesPendentes > 0 && (
          <>
            <b className="tabular">{plural(promocoesPendentes, 'item classificado', 'itens classificados')}</b>
            {` como iniciativa ${promocoesPendentes === 1 ? 'ainda não virou' : 'ainda não viraram'} iniciativa.`}
          </>
        )}
      </span>
      <a className="btn btn-ghost" href={routeHash({ tab: 'triagem' })}>Classificar</a>
    </div>
  );
}
