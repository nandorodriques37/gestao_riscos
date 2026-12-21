import { round1, scoreTier, type BadgeKind } from '../../lib/calculations';
import { ROTULO_GRUPO } from '../../lib/filaRiscosUi';
import type { GrupoFila } from '../../lib/portfolioMetrics';
import { plural } from '../../lib/portfolioLabels';
import { EmptyState } from '../common/EmptyState';

export interface RiskListItem {
  id: string;
  risco: string;
  combo: string;
  score: number | null;
  /** Grupo da Fila; `null` = encerrado. */
  grupo: GrupoFila | null;
}

const BADGE_GRUPO: Record<GrupoFila, BadgeKind> = {
  pronto_fechar: 'atencao',
  sem_tratamento: 'risco',
  em_tratamento: 'neutro',
  mitigado: 'ok',
  aceito: 'neutro',
};

export function RiskDescriptionTable({ riskList }: { riskList: RiskListItem[] }) {
  return (
    <div className="card">
      <div className="section-title">Os riscos de maior exposição aparecem primeiro</div>
      <div className="section-subtitle">{plural(riskList.length, 'risco', 'riscos')} no recorte atual · os gráficos acima filtram esta lista e os indicadores</div>
      <div className="desc-table-wrap">
        <table className="desc-table">
          <thead>
            <tr>
              <th className="col-risco">Risco</th>
              <th>Área · Categoria</th>
              <th className="center col-score">Score</th>
              <th className="center col-status">Tratamento</th>
            </tr>
          </thead>
          <tbody>
            {riskList.length === 0 ? (
              <tr>
                <td colSpan={4}><EmptyState message="Nenhum risco encontrado com esse recorte." /></td>
              </tr>
            ) : (
              riskList.map(rk => (
                <tr key={rk.id}>
                  <td>{rk.risco}</td>
                  <td className="muted">{rk.combo}</td>
                  <td className="center" data-rotulo="Score">
                    <span className="tier-chip" data-tier={scoreTier(rk.score)}>
                      <span className="tier-dot" />
                      {rk.score != null ? round1(rk.score) : '—'}
                    </span>
                  </td>
                  <td className="center">
                    <span className="badge" data-badge={rk.grupo ? BADGE_GRUPO[rk.grupo] : 'neutro'}>
                      {rk.grupo ? ROTULO_GRUPO[rk.grupo] : 'Encerrado'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
