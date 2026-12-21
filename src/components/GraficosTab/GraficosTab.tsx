import { useMemo, useState, type ReactNode } from 'react';
import type { AcaoRisco, GraphFilter, Iniciativa, StoredRiskRecord } from '../../types';
import { computeScore, scoreTier, ROTULO_TIER, type TierKind } from '../../lib/calculations';
import { buildDonutGradient } from '../../lib/donut';
import {
  andamentoDoTratamento, grupoDaFila, riscosMapeados, tratamentoDosRiscos, type GrupoFila,
} from '../../lib/portfolioMetrics';
import { matchGraphFilter, graphFilterLabel, type LinhaAnalise } from './graphFilter';
import { buildScoreBars, buildRecursoBars } from './scoreBars';
import { FilterBanner } from './FilterBanner';
import { Kpi, KpiRow } from '../common/Kpi';
import { formatarNumero, plural } from '../../lib/portfolioLabels';
import { julgar } from '../../lib/portfolioUi';
import { Heatmap } from './Heatmap';
import { CriticidadeDonut, type CritLegendItem } from './CriticidadeDonut';
import { RiskDescriptionTable, type RiskListItem } from './RiskDescriptionTable';
import { ScoreBarList } from './ScoreBarList';
import { TierColorLegend } from './TierColorLegend';
import { TratamentoDonut } from './TratamentoDonut';
import { RecursoBars } from './RecursoBars';

interface GraficosTabProps {
  records: StoredRiskRecord[];
  /** O plano de ação: é dele que sai o estado do tratamento, nunca do `status` do risco. */
  acoes: AcaoRisco[];
  iniciativas: Iniciativa[];
  /**
   * Barra de título com o alternador de leitura, montada pelo `App`. Esta tela
   * era uma aba própria e começava direto num filtro, sem título nenhum — hoje
   * é a leitura "Análise" da seção Riscos e usa o mesmo cabeçalho do Rastro.
   */
  cabecalho?: (titulo: ReactNode, subtitulo: string) => ReactNode;
}

// A faixa sai de `scoreTier` e o nome de `ROTULO_TIER` — os limiares estavam
// reescritos aqui, uma quarta cópia da mesma regra de negócio.
const CRIT_DEFS: { label: string; tier: TierKind }[] =
  (['critico', 'alto', 'medio', 'baixo'] as const).map(tier => ({
    tier, label: ROTULO_TIER[tier],
  }));

export function GraficosTab({ records, acoes, iniciativas, cabecalho }: GraficosTabProps) {
  const [graphFilter, setGraphFilterState] = useState<GraphFilter>(null);

  function toggleGraphFilter(gf: GraphFilter) {
    setGraphFilterState(cur => (cur && JSON.stringify(cur) === JSON.stringify(gf) ? null : gf));
  }

  // Só risco com descrição, com o estado que a Fila de decisão dá a ele: as
  // duas leituras da mesma aba não podem contar bases diferentes.
  const linhas = useMemo<LinhaAnalise[]>(
    () => tratamentoDosRiscos(riscosMapeados(records), acoes, iniciativas).map(t => ({
      risco: t.risco, score: computeScore(t.risco), grupo: grupoDaFila(t), acoes: t.acoes,
    })),
    [records, acoes, iniciativas],
  );
  const recorte = useMemo(() => linhas.filter(l => matchGraphFilter(l, graphFilter)), [linhas, graphFilter]);
  const riscosNoRecorte = useMemo(() => recorte.map(l => l.risco), [recorte]);

  const riskList: RiskListItem[] = useMemo(() => recorte
    .map(l => ({
      id: l.risco.id,
      risco: l.risco.risco,
      combo: [l.risco.area, l.risco.categoria].filter(Boolean).join(' · '),
      score: l.score,
      grupo: l.grupo,
    }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), [recorte]);

  const porGrupo = useMemo(() => {
    const n: Record<GrupoFila, number> = {
      pronto_fechar: 0, sem_tratamento: 0, em_tratamento: 0, mitigado: 0, aceito: 0,
    };
    for (const l of recorte) if (l.grupo) n[l.grupo]++;
    return n;
  }, [recorte]);

  const categoryBars = useMemo(() => buildScoreBars(riscosNoRecorte, 'categoria'), [riscosNoRecorte]);
  const areaBars = useMemo(() => buildScoreBars(riscosNoRecorte, 'area'), [riscosNoRecorte]);
  const rotinaBars = useMemo(() => buildScoreBars(riscosNoRecorte, 'rotina'), [riscosNoRecorte]);
  const recursoBars = useMemo(() => buildRecursoBars(recorte), [recorte]);

  const scoredVals = useMemo(
    () => recorte.map(l => l.score).filter((sc): sc is number => sc != null),
    [recorte],
  );
  const totalAvaliados = scoredVals.length;
  const criticosCount = scoredVals.filter(sc => scoreTier(sc) === 'critico').length;
  // O título fala do registro inteiro, não do recorte do heatmap: clicar numa
  // célula não pode trocar a frase da página.
  const criticosTodos = useMemo(() => linhas.filter(l => scoreTier(l.score) === 'critico'), [linhas]);
  const criticosAltaProbab = criticosTodos.filter(l => (l.risco.probab ?? 0) >= 4).length;
  const scoreMedio = totalAvaliados ? scoredVals.reduce((a, b) => a + b, 0) / totalAvaliados : null;

  const { critLegend, critDonutBg } = useMemo(() => {
    const legend: CritLegendItem[] = CRIT_DEFS.map(d => {
      const count = scoredVals.filter(sc => scoreTier(sc) === d.tier).length;
      return {
        label: d.label,
        tier: d.tier,
        count,
        pct: totalAvaliados ? Math.round((count / totalAvaliados) * 100) : 0,
      };
    });
    const arcos = legend.map(l => ({ cor: `--tier-${l.tier}`, count: l.count }));
    return { critLegend: legend, critDonutBg: buildDonutGradient(arcos, totalAvaliados) };
  }, [scoredVals, totalAvaliados]);

  // A conta de `estadoTratamento`: ação cancelada some, e a que está dentro de
  // uma iniciativa só conta como concluída quando a iniciativa conclui.
  const plano = useMemo(
    () => andamentoDoTratamento(recorte.flatMap(l => l.acoes), iniciativas),
    [recorte, iniciativas],
  );

  return (
    <div className="tab-page-lg">
      {cabecalho?.(
        linhas.length === 0 ? 'Análise de riscos' : criticosTodos.length === 0 ? 'Nenhum risco crítico' : (
          <>
            <em>{plural(criticosTodos.length, 'risco crítico', 'riscos críticos')}</em>
            {`, ${criticosAltaProbab} com probabilidade 4 ou 5`}
          </>
        ),
        `${plural(linhas.length, 'risco mapeado', 'riscos mapeados')} · criticidade = probabilidade × impacto · clique numa célula para recortar`,
      )}

      {graphFilter && (
        <FilterBanner label={graphFilterLabel(graphFilter)} count={recorte.length} onClear={() => setGraphFilterState(null)} />
      )}

      <KpiRow colunas={4}>
        <Kpi
          label="Riscos avaliados"
          valor={totalAvaliados}
          sub={`de ${recorte.length}`}
          acento="brand"
        />
        <Kpi label="Score médio (P × I)" valor={formatarNumero(scoreMedio, 1)} acento="medio" />
        <Kpi
          label="Riscos críticos" valor={criticosCount} acento="critico"
          {...(criticosCount > 0 ? julgar('risco', 'Crítico') : {})}
        />
        <Kpi
          label="Ações concluídas" acento="baixo"
          valor={plano.total > 0 ? `${Math.round((plano.concluidas / plano.total) * 100)}%` : '—'}
          sub={plano.total > 0 ? `${plano.concluidas} de ${plano.total} no plano de ação` : 'nenhuma ação no plano'}
        />
      </KpiRow>

      <div className="grid-heat">
        <Heatmap records={riscosNoRecorte} onCellClick={(prob, imp) => toggleGraphFilter({ type: 'heat', prob, imp })} />
        <CriticidadeDonut
          totalAvaliados={totalAvaliados}
          critLegend={critLegend}
          donutBg={critDonutBg}
          activeLabel={graphFilter?.type === 'criticidade' ? graphFilter.value : null}
          onLegendClick={label => toggleGraphFilter({ type: 'criticidade', value: label })}
        />
      </div>

      <RiskDescriptionTable riskList={riskList} />

      <div className="grid-2">
        <div className="card">
          <div className="section-title">{categoryBars[0] ? `${categoryBars[0].name} concentra a exposição por categoria` : 'Sem exposição calculada por categoria'}</div>
          <div className="section-subtitle">Score inerente total (probabilidade × impacto) por categoria — barras coloridas pela criticidade</div>
          <ScoreBarList bars={categoryBars} onClick={name => toggleGraphFilter({ type: 'categoria', value: name })} />
        </div>
        <div className="card">
          <div className="section-title">{areaBars[0] ? `${areaBars[0].name} concentra a exposição por área` : 'Sem exposição calculada por área'}</div>
          <div className="section-subtitle">Score inerente total (probabilidade × impacto) por área — barras coloridas pela criticidade</div>
          <ScoreBarList bars={areaBars} onClick={name => toggleGraphFilter({ type: 'area', value: name })} />
        </div>
      </div>

      <div className="card">
        <div className="section-header-row">
          <div>
            <div className="section-title">{rotinaBars[0] ? `${rotinaBars[0].name} concentra a exposição por rotina` : 'Sem exposição calculada por rotina'}</div>
            <div className="section-subtitle">Score inerente total (probabilidade × impacto) por rotina — barras coloridas pela criticidade</div>
          </div>
          <TierColorLegend />
        </div>
        <ScoreBarList bars={rotinaBars} tight onClick={name => toggleGraphFilter({ type: 'rotina', value: name })} />
      </div>

      <TratamentoDonut
        contagem={porGrupo}
        activeLabel={graphFilter?.type === 'tratamento' ? graphFilter.value : null}
        onLegendClick={label => toggleGraphFilter({ type: 'tratamento', value: label })}
      />

      <RecursoBars bars={recursoBars} onClick={name => toggleGraphFilter({ type: 'recurso', value: name })} />
    </div>
  );
}
