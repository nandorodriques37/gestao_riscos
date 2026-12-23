import type { ReactNode } from 'react';
import { ROTULO_GRUPO } from '../../lib/filaRiscosUi';
import {
  contarGrupos, FALTAS, FILTRO_VAZIO, noFiltro, opcoesDoCampo, ROTULO_FALTA, semCampo,
  type FiltroRiscos, type LinhaRisco,
} from '../../lib/linhasDeRisco';
import { GRUPOS_FILA } from '../../lib/portfolioMetrics';
import { BarraDeLista } from '../common/BarraDeLista';

/**
 * A barra dos três modos de Riscos: as pílulas são os grupos da Fila, com a
 * contagem, e por isso não há faixa de números sobre a lista. O filtro mora no
 * `App`: trocar de modo muda a leitura, nunca o recorte.
 */
export function BarraRiscos({ linhas, filtro, onFiltro, extra }: {
  /** O que o modo lista, antes do filtro (a Fila não leva os encerrados). */
  linhas: LinhaRisco[];
  filtro: FiltroRiscos;
  onFiltro: (f: FiltroRiscos) => void;
  /** Só na Tabela: a densidade e a ordem. */
  extra?: ReactNode;
}) {
  const mudar = (p: Partial<FiltroRiscos>) => onFiltro({ ...filtro, ...p });
  const base = linhas.filter(l => noFiltro(l, filtro, false));
  const n = contarGrupos(base);
  const campo = (rotulo: string, chave: 'area' | 'categoria') => (
    <label>
      {rotulo}
      <select className="select-filter" value={filtro[chave]} onChange={e => mudar({ [chave]: e.target.value })}>
        <option value="">Todas</option>
        {opcoesDoCampo(linhas, chave, filtro[chave]).map(o => <option key={o}>{o}</option>)}
      </select>
    </label>
  );

  return (
    <BarraDeLista
      chave="riscos.filtros"
      rotulo="Estado do risco"
      pilulas={[
        { id: '', rotulo: 'Todos', n: base.length },
        ...GRUPOS_FILA
          .filter(g => g !== 'aceito' || n.aceito > 0 || filtro.grupo === 'aceito')
          .map(g => ({ id: g, rotulo: ROTULO_GRUPO[g], n: n[g] })),
      ]}
      ativa={filtro.grupo}
      onPilula={grupo => mudar({ grupo })}
      busca={{ rotulo: 'Buscar riscos', dica: 'Buscar risco', valor: filtro.busca, onMudar: busca => mudar({ busca }) }}
      ativos={[filtro.area, filtro.categoria, filtro.falta].filter(Boolean).length}
      onLimpar={() => onFiltro({ ...FILTRO_VAZIO, grupo: filtro.grupo })}
      filtros={(
        <>
          {campo('Área', 'area')}
          {campo('Categoria', 'categoria')}
          <label>
            Falta preencher
            <select className="select-filter" value={filtro.falta} onChange={e => mudar({ falta: e.target.value as FiltroRiscos['falta'] })}>
              <option value="">Tanto faz</option>
              {FALTAS.map(f => <option key={f} value={f}>{ROTULO_FALTA[f]} · {linhas.filter(l => semCampo(l, f)).length}</option>)}
            </select>
          </label>
          {extra}
        </>
      )}
    />
  );
}
