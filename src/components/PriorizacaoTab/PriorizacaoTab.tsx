import { useMemo, useState } from 'react';
import type { Iniciativa, Objetivo, Pessoa, Quadrant, RiskRecord, StatusFilterValue } from '../../types';
import { normStatus } from '../../lib/calculations';
import { buildActionable, buildActionableDeIniciativas, compararPrioridade, estaConcluido } from './actionable';
import { buildMatrixPoints, buildRankedList } from './matrixPoints';
import { buildPriorityGroups } from './priorityGroups';
import { QUADRANT_NAMES, quadrantOf } from './quadrant';
import { QuadrantMatrix } from './QuadrantMatrix';
import { RankedList } from './RankedList';
import { ResourceSummary } from './ResourceSummary';
import { TierColorLegend } from '../GraficosTab/TierColorLegend';
import { Insight } from '../common/Insight';
import { FaltamDados } from '../common/FaltamDados';
import { faltamDadosDaPriorizacao } from '../../lib/faltamDados';
import { formatarNota, formatarNumero } from '../../lib/portfolioLabels';

interface PriorizacaoTabProps {
  records: RiskRecord[];
  iniciativas: Iniciativa[];
  objetivos: Objetivo[];
  pessoas: Pessoa[];
  onAbrirIniciativa: (id: string) => void;
}

const STATUS_PILLS: StatusFilterValue[] = ['Todos', 'Não iniciado', 'Em andamento', 'Concluído'];

type Fonte = 'iniciativas' | 'riscos';

export function PriorizacaoTab({
  records, iniciativas, objetivos, pessoas, onAbrirIniciativa,
}: PriorizacaoTabProps) {
  const [prioStatusFilter, setPrioStatusFilter] = useState<StatusFilterValue>('Todos');
  // Ranks destacados: um (clique na lista) ou todos do mesmo ponto (bolha com contagem).
  const [selectedRanks, setSelectedRanks] = useState<number[] | null>(null);
  const [selectedQuadrant, setSelectedQuadrant] = useState<Quadrant | null>(null);

  const dosRiscos = useMemo(() => buildActionable(records), [records]);
  const dasIniciativas = useMemo(
    () => buildActionableDeIniciativas(iniciativas, objetivos, pessoas),
    [iniciativas, objetivos, pessoas],
  );

  // A leitura de hoje é a iniciativa: esforço, impacto e gravidade descrevem a
  // ação, não a ameaça, e mudaram de dono na migração. Enquanto não houver
  // nenhuma iniciativa priorizável, a tela continua lendo os riscos — assim ela
  // não fica vazia no meio da transição.
  const [fonte, setFonte] = useState<Fonte>('iniciativas');
  // Hover cruzado: a bolha destaca a linha da lista, e a linha destaca a bolha.
  const [hoverRank, setHoverRank] = useState<number | null>(null);
  const podeEscolher = dasIniciativas.length > 0 && dosRiscos.length > 0;
  const fonteEfetiva: Fonte = dasIniciativas.length === 0 ? 'riscos' : fonte;

  const actionableAll = fonteEfetiva === 'riscos' ? dosRiscos : dasIniciativas;
  const prioTotalCount = actionableAll.length;
  const substantivo = fonteEfetiva === 'riscos' ? 'ações' : 'iniciativas';
  const unidade = fonteEfetiva === 'riscos' ? 'ação' : 'iniciativa';

  const actionable = useMemo(
    () => (prioStatusFilter === 'Todos' ? actionableAll : actionableAll.filter(x => normStatus(x.item.status) === prioStatusFilter)),
    [actionableAll, prioStatusFilter],
  );
  const prioVisibleCount = actionable.length;

  const ranked = useMemo(() => actionable.slice().sort(compararPrioridade), [actionable]);

  const matrixPoints = useMemo(
    () => buildMatrixPoints(ranked, selectedRanks, selectedQuadrant),
    [ranked, selectedRanks, selectedQuadrant],
  );
  const matrixList = useMemo(() => buildRankedList(ranked), [ranked]);

  const { matrixListFiltered, matrixListTitle } = useMemo(() => {
    if (selectedRanks != null) {
      const n = selectedRanks.length;
      return {
        matrixListFiltered: matrixList.filter(it => selectedRanks.includes(it.rankIndex)),
        matrixListTitle: n === 1 ? `${unidade[0].toUpperCase()}${unidade.slice(1)} selecionada` : `${n} ${substantivo} no mesmo ponto`,
      };
    }
    if (selectedQuadrant != null) {
      const filtered = matrixList.filter(it => it.quadrant === selectedQuadrant);
      return {
        matrixListFiltered: filtered,
        matrixListTitle: `${QUADRANT_NAMES[selectedQuadrant]} · ${filtered.length} ${filtered.length === 1 ? substantivo.slice(0, -1) : substantivo}`,
      };
    }
    return { matrixListFiltered: matrixList, matrixListTitle: 'Ranking de priorização' };
  }, [matrixList, selectedRanks, selectedQuadrant, substantivo, unidade]);

  const matrixFilterActive = selectedRanks != null || selectedQuadrant != null;

  /** Iniciativa por trás do item destacado — o ranking leva ao detalhe dela. */
  const iniciativaSelecionada = selectedRanks?.length === 1
    ? ranked[selectedRanks[0]]?.iniciativaId ?? null
    : null;

  // O título e o "Comece por aqui" leem só o que está aberto: a concluída segue
  // no ranking e na matriz, mas recomendar começar por ela seria falso.
  const abertos = useMemo(() => ranked.filter(x => !estaConcluido(x)), [ranked]);
  // Ganho rápido = alto impacto, baixo esforço.
  const ganhosRapidos = useMemo(
    () => abertos.filter(x => x.item.esforco != null && x.item.impacto2 != null
      && quadrantOf(x.item.esforco, x.item.impacto2) === 'qw').length,
    [abertos],
  );
  const lider = abertos[0];

  const priorityGroups = useMemo(() => buildPriorityGroups(actionable), [actionable]);

  function handleBubbleClick(ranks: number[]) {
    setSelectedRanks(cur => (cur && cur.length === ranks.length && cur.every((r, i) => r === ranks[i]) ? null : ranks));
    setSelectedQuadrant(null);
  }

  function handleRankClick(rankIndex: number) {
    handleBubbleClick([rankIndex]);
  }

  function handleQuadrantClick(q: Quadrant) {
    setSelectedQuadrant(cur => (cur === q ? null : q));
    setSelectedRanks(null);
  }

  function clearMatrixFilter() {
    setSelectedRanks(null);
    setSelectedQuadrant(null);
  }

  return (
    <div className="tab-page-lg">
      {/* Esta tela era a única, junto da Análise, que começava direto num
          filtro — sem dizer o que era nem o que estava rankeando. */}
      <div className="page-bar">
        <div>
          <div className="page-title">
            {abertos.length === 0 ? 'Priorização' : ganhosRapidos === 0
              ? `Nenhuma ${unidade} aberta é ganho rápido`
              : ganhosRapidos === 1
                ? `1 ${unidade} aberta rende mais com menos esforço`
                : `${ganhosRapidos} ${substantivo} abertas rendem mais com menos esforço`}
          </div>
          <div className="page-subtitle">
            {fonteEfetiva === 'iniciativas'
              ? 'O que fazer primeiro no portfólio: impacto ÷ esforço + gravidade, '
                + 'com a matriz de quadrantes e o ranking'
              : 'Leitura anterior: os mesmos três campos ainda preenchidos no registro de risco'}
          </div>
        </div>
      </div>

      <div className="prio-filter-row">
        <span className="prio-filter-label">Filtrar por status:</span>
        {STATUS_PILLS.map(s => (
          <button
            key={s}
            className={`filter-pill${prioStatusFilter === s ? ' active' : ''}`}
            onClick={() => setPrioStatusFilter(s)}
          >
            {s}
          </button>
        ))}
        {podeEscolher && (
          <div className="view-toggle" role="group" aria-label="Origem do ranking">
            <button
              className={fonteEfetiva === 'iniciativas' ? 'active' : ''}
              onClick={() => setFonte('iniciativas')}
              aria-pressed={fonteEfetiva === 'iniciativas'}
            >
              Iniciativas · {dasIniciativas.length}
            </button>
            <button
              className={fonteEfetiva === 'riscos' ? 'active' : ''}
              onClick={() => setFonte('riscos')}
              aria-pressed={fonteEfetiva === 'riscos'}
              title="Leitura anterior: os mesmos três campos ainda preenchidos no registro de risco."
            >
              Riscos · {dosRiscos.length}
            </button>
          </div>
        )}
        <span className="prio-filter-count">
          {prioVisibleCount} de {prioTotalCount} {substantivo}
        </span>
      </div>

      <div className="card priority-workspace">
        <div className="section-header-row">
          <div>
            <div className="section-title">Matriz Esforço × Impacto</div>
            <div className="section-subtitle">
              Número = ranking · Selo = itens no mesmo ponto · Tamanho = gravidade · Cor = nível de priorização · Clique para destacar
            </div>
          </div>
          <div className="actions-row">
            {iniciativaSelecionada && (
              <button
                className="btn btn-outline-navy"
                onClick={() => onAbrirIniciativa(iniciativaSelecionada)}
              >
                Abrir iniciativa
              </button>
            )}
            <TierColorLegend labels={['Crítica', 'Alta', 'Média', 'Baixa']} redondo />
          </div>
        </div>

        <div className="matrix-layout">
          <QuadrantMatrix
            points={matrixPoints}
            selectedQuadrant={selectedQuadrant}
            onBubbleClick={handleBubbleClick}
            onQuadrantClick={handleQuadrantClick}
            hoverRank={hoverRank}
            onHover={setHoverRank}
          />
          <RankedList
            items={matrixListFiltered}
            title={matrixListTitle}
            filterActive={matrixFilterActive}
            selectedRanks={selectedRanks}
            onItemClick={handleRankClick}
            onClearFilter={clearMatrixFilter}
            hoverRank={hoverRank}
            onHover={setHoverRank}
          />
        </div>
      </div>

      {lider && (
        <Insight>
          <b>{lider.item.rotulo}</b>, com prioridade <b>{formatarNumero(lider.prioriz, 2)}</b> e esforço {formatarNota(lider.item.esforco)}.
        </Insight>
      )}

      {fonteEfetiva === 'iniciativas' && (
        <FaltamDados
          titulo="Faltam dados para a matriz"
          apoio="Iniciativa sem esforço ou sem impacto não tem ponto no gráfico. Cada linha abre a primeira que falta."
          itens={faltamDadosDaPriorizacao(iniciativas).map(f => ({
            rotulo: f.rotulo, feitos: f.feitos, total: f.total,
            onAbrir: f.ids[0] ? () => onAbrirIniciativa(f.ids[0]) : undefined,
          }))}
        />
      )}

      <ResourceSummary
        groups={priorityGroups}
        substantivo={substantivo}
        singular={fonteEfetiva === 'riscos' ? 'Ação' : 'Iniciativa'}
        colunaContexto={fonteEfetiva === 'riscos' ? 'Área · Rotina · Categoria' : 'Objetivo · Dono'}
      />
    </div>
  );
}
