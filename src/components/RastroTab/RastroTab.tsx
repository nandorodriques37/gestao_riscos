import { useMemo, useState } from 'react';
import type { AcaoRisco, RiskRecord, SituacaoRisco, StoredRiskRecord, Tab } from '../../types';
import { SITUACOES_RISCO } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { computeScore, scoreTier } from '../../lib/calculations';
import {
  tratamentoDosRiscos, prontosParaFechar, riscosMitigados, exposicaoResidual,
  riscosSemObjetivo, riscosMapeados, hojeISO, type EstadoTratamento,
} from '../../lib/portfolioMetrics';
import {
  ROTULO_SITUACAO, AJUDA_SITUACAO, BADGE_SITUACAO, ROTULO_STATUS_ACAO,
  BADGE_STATUS_ACAO, formatarData, formatarMoeda, nomeRisco, plural,
} from '../../lib/portfolioLabels';
import { ROTULO_TRATAMENTO, BADGE_TRATAMENTO, AJUDA_TRATAMENTO } from '../../lib/portfolioUi';
import { EmptyState } from '../common/EmptyState';
import { Kpi, KpiRow } from '../common/Kpi';
import { julgar } from '../../lib/portfolioUi';

interface RastroTabProps {
  records: StoredRiskRecord[];
  pf: UsePortfolio;
  onAtualizarRisco: (id: string, patch: Partial<RiskRecord>) => void;
  onAbrirRisco: (id: string) => void;
  onAbrirIniciativa: (id: string) => void;
  onPromoverAcao: (acao: AcaoRisco) => void;
  onIrPara: (tab: Tab) => void;
  /** Barra de título montada pelo `App`; a aba passa o título que ela calcula. */
  cabecalho: (titulo: React.ReactNode, subtitulo: string) => React.ReactNode;
}

const FILTROS: { chave: EstadoTratamento | 'todos'; label: string }[] = [
  { chave: 'todos', label: 'Todos' },
  { chave: 'tratamento_concluido', label: 'Tratamento entregue' },
  { chave: 'em_tratamento', label: 'Em tratamento' },
  { chave: 'sem_tratamento', label: 'Sem tratamento' },
  { chave: 'aceito', label: 'Aceitos' },
];

/**
 * Rastro de mitigação: o registro de risco lido pelo tratamento, não pelo
 * cadastro. Uma linha por risco mostra as ações, para onde cada uma foi
 * (autônoma ou dentro de uma iniciativa) e o estado derivado disso.
 *
 * O balde de "prontos para fechar" é o ponto da tela: o sistema prova que o
 * tratamento foi entregue, mas quem declara o risco mitigado é o gestor. Deriva
 * a evidência, não a decisão.
 */
export function RastroTab({
  records, pf, onAtualizarRisco, onAbrirRisco, onAbrirIniciativa, onPromoverAcao,
  onIrPara, cabecalho,
}: RastroTabProps) {
  const { portfolio } = pf;
  const { iniciativas, acoes_risco, pessoas } = portfolio;
  const [filtro, setFiltro] = useState<EstadoTratamento | 'todos'>('todos');
  const [busca, setBusca] = useState('');

  const hojeStr = hojeISO();
  const ano = Number(hojeStr.slice(0, 4));

  const pessoaPorId = useMemo(() => new Map(pessoas.map(p => [p.id, p.nome])), [pessoas]);
  const iniciativaPorId = useMemo(() => new Map(iniciativas.map(i => [i.id, i])), [iniciativas]);

  // Linha em branco não é risco: é como se adiciona uma (ver `riscosMapeados`).
  // Sem este filtro o rastro listava 62 linhas e dizia "38 sem tratamento"
  // onde o Painel e a tabela dizem 20 — três números para a mesma pergunta.
  const mapeados = useMemo(() => riscosMapeados(records), [records]);
  const tratamento = useMemo(
    () => tratamentoDosRiscos(mapeados, acoes_risco, iniciativas),
    [mapeados, acoes_risco, iniciativas],
  );
  const prontos = useMemo(
    () => prontosParaFechar(mapeados, acoes_risco, iniciativas),
    [mapeados, acoes_risco, iniciativas],
  );
  const mitigados = useMemo(() => riscosMitigados(mapeados, ano), [mapeados, ano]);
  const exposicao = useMemo(() => exposicaoResidual(mapeados), [mapeados]);

  /**
   * Riscos que não chegam a objetivo nenhum. Tratar não é o mesmo que proteger
   * um resultado: uma mitigação autônoma resolve a ameaça, mas não diz o que
   * ela defende. É o elo que o Painel cobra, marcado aqui na própria linha.
   */
  const semObjetivo = useMemo(
    () => new Set(riscosSemObjetivo(mapeados, acoes_risco, iniciativas).map(r => r.id)),
    [mapeados, acoes_risco, iniciativas],
  );

  /** Riscos com ao menos uma ação viva ou tratamento entregue: tudo que não é "sem tratamento" nem aceito. */
  const comTratamento = useMemo(
    () => tratamento.filter(t => t.estado === 'em_tratamento' || t.estado === 'tratamento_concluido'),
    [tratamento],
  );
  /** Tratados que, mesmo assim, não protegem objetivo nenhum: o elo que o título cobra. */
  const tratadosSemObjetivo = useMemo(
    () => comTratamento.filter(t => semObjetivo.has(t.risco.id)).length,
    [comTratamento, semObjetivo],
  );

  const contagem = useMemo(() => {
    const c = new Map<EstadoTratamento, number>();
    tratamento.forEach(t => c.set(t.estado, (c.get(t.estado) ?? 0) + 1));
    return c;
  }, [tratamento]);

  const visiveis = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return tratamento.filter(t => {
      if (filtro !== 'todos' && t.estado !== filtro) return false;
      if (!q) return true;
      return [t.risco.risco, t.risco.area, t.risco.categoria, t.risco.rotina]
        .join(' ').toLowerCase().includes(q);
    });
  }, [tratamento, filtro, busca]);

  /** Confirma a decisão do gestor. É aqui que sai o número que vai ao comitê. */
  function confirmarSituacao(id: string, situacao: SituacaoRisco) {
    onAtualizarRisco(id, {
      situacao,
      // Sem data, "mitigados no ano" não tem como ser contado.
      data_situacao: situacao === '' ? null : hojeStr,
    });
  }

  const migracaoNaoRodou = acoes_risco.length === 0;

  return (
    <div className="tab-page-lg">
      {cabecalho(
        tratamento.length === 0 ? 'Rastro de mitigação' : (
          <>
            {plural(comTratamento.length, 'risco tem', 'riscos têm')} tratamento
            {tratadosSemObjetivo > 0 && (
              <>, <em>{tratadosSemObjetivo === 1 ? '1 não sustenta objetivo' : `${tratadosSemObjetivo} não sustentam objetivo`}</em></>
            )}
          </>
        ),
        'Cada risco seguido até o objetivo: risco → ação → iniciativa → objetivo',
      )}

      <KpiRow colunas={4}>
        <Kpi
          label={`Mitigados em ${ano}`}
          valor={mitigados.length}
          sub="confirmados por você, com data"
          acento="baixo"
          {...(mitigados.length > 0 ? julgar('ok', 'Mitigado') : {})}
        />
        <Kpi
          label="Prontos para fechar"
          valor={prontos.length}
          sub="tratamento entregue, decisão pendente"
          acento="brand"
          {...(prontos.length > 0 ? julgar('atencao', 'Decisão pendente') : {})}
        />
        <Kpi
          label="Em tratamento"
          valor={contagem.get('em_tratamento') ?? 0}
          sub="com ação ou iniciativa em aberto"
          acento="medio"
        />
        <Kpi
          label="Sem tratamento"
          valor={contagem.get('sem_tratamento') ?? 0}
          // "R$ 0" seria o campo em branco passando por resultado.
          sub={exposicao.semValor === exposicao.riscos
            ? 'nenhum risco aberto com exposição declarada'
            : `${formatarMoeda(exposicao.total)} de exposição aberta no total`}
          acento="critico"
          {...((contagem.get('sem_tratamento') ?? 0) > 0 ? julgar('risco', 'Sem tratamento') : {})}
        />
      </KpiRow>

      {migracaoNaoRodou && (
        <div className="card">
          <EmptyState
            message="Os planos de ação ainda não foram extraídos"
            hint="Sem as ações em linha própria, o rastro não tem o que seguir: todo risco aparece como sem tratamento. A extração não altera nenhum registro."
            action={{ label: 'Ir para a Triagem', onClick: () => onIrPara('triagem') }}
          />
        </div>
      )}

      {prontos.length > 0 && (
        <div className="card rastro-balde">
          <div className="section-title">
            {plural(prontos.length, 'risco pronto para fechar', 'riscos prontos para fechar')}
          </div>
          <div className="bento-sub">
            Toda mitigação viva concluiu — e, quando estava dentro de uma iniciativa, a
            iniciativa também. O sistema prova a entrega; declarar a ameaça derrubada é sua.
          </div>
          <div className="rastro-grid">
            {prontos.map(t => (
              <div className="rastro-item" key={t.risco.id}>
                <button
                  className="link-ini"
                  onClick={() => onAbrirRisco(t.risco.id)}
                  title={nomeRisco(t.risco)}
                >
                  {nomeRisco(t.risco)}
                </button>
                <div className="ini-meta">
                  <span>
                    {[t.risco.area, plural(t.acoes.length, 'ação entregue', 'ações entregues')]
                      .filter(Boolean).join(' · ')}
                  </span>
                </div>
                <div className="actions-row">
                  <button
                    className="btn btn-navy"
                    onClick={() => confirmarSituacao(t.risco.id, 'mitigado')}
                  >
                    Confirmar mitigado
                  </button>
                  <button
                    className="btn btn-ghost"
                    onClick={() => confirmarSituacao(t.risco.id, 'obsoleto')}
                    title={AJUDA_SITUACAO.obsoleto}
                  >
                    Obsoleto
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="filter-row">
        <input
          className="search-input"
          placeholder="Buscar risco…"
          value={busca}
          onChange={e => setBusca(e.target.value)}
        />
        <div className="filter-pills">
          {FILTROS.map(f => (
            <button
              key={f.chave}
              className={`filter-pill${filtro === f.chave ? ' active' : ''}`}
              onClick={() => setFiltro(f.chave)}
            >
              {f.label}
              {f.chave !== 'todos' && ` · ${contagem.get(f.chave) ?? 0}`}
            </button>
          ))}
        </div>
        <span className="filter-count">{visiveis.length} de {tratamento.length}</span>
      </div>

      <div className="card rastro-lista">
        {visiveis.length === 0 ? (
          <EmptyState
            message="Nenhum risco com esse recorte"
            hint="Troque o filtro de estado ou limpe a busca."
          />
        ) : (
          <>
            <div className="rastro-linha rastro-cabecalho">
              <div className="fato-label">Risco</div>
              <div className="fato-label">Score</div>
              <div className="fato-label">Mitigações e para onde foram</div>
              <div className="fato-label">Estado derivado</div>
              <div className="fato-label">Situação declarada</div>
            </div>

            {visiveis.map(t => {
              const score = computeScore(t.risco);
              const situacao = (t.risco.situacao ?? '') as SituacaoRisco;
              return (
                <div className="rastro-linha" key={t.risco.id}>
                  <div data-rotulo="Risco">
                    <button
                      className="rastro-risco link-ini"
                      onClick={() => onAbrirRisco(t.risco.id)}
                      title={nomeRisco(t.risco)}
                    >
                      {nomeRisco(t.risco)}
                    </button>
                    {/* Uma string só, não uma sequência de spans: quebrando a linha,
                        o separador ficava órfão no fim da primeira. */}
                    <div className="ini-meta">
                      <span className="tabular">
                        {[
                          t.risco.area,
                          t.risco.resposta,
                          t.risco.exposicao_rs != null ? formatarMoeda(t.risco.exposicao_rs) : null,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  </div>

                  <div data-rotulo="Score">
                    <span className="tier-chip" data-tier={scoreTier(score)}>
                      <span className="tier-dot" aria-hidden="true" />
                      {score == null ? '—' : String(score).replace('.', ',')}
                    </span>
                  </div>

                  <div data-rotulo="Mitigações e para onde foram">
                    {t.acoes.length === 0 ? (
                      <div className="lista-nota">
                        {t.risco.resposta === 'Aceitar'
                          ? 'Resposta aceitar — não se cobra ação.'
                          : 'Nenhuma ação cadastrada.'}
                      </div>
                    ) : (
                      t.acoes.map(a => {
                        const ini = a.iniciativa_id ? iniciativaPorId.get(a.iniciativa_id) : undefined;
                        return (
                          <div className="rastro-acao" data-em-iniciativa={Boolean(ini)} key={a.id}>
                            <div className="rastro-acao-texto">{a.descricao}</div>
                            <div className="ini-meta">
                              <span className="badge" data-badge={BADGE_STATUS_ACAO[a.status]}>
                                {ROTULO_STATUS_ACAO[a.status]}
                              </span>
                              {ini ? (
                                <>
                                  <span>dentro de</span>
                                  <button className="link-ini" onClick={() => onAbrirIniciativa(ini.id)}>
                                    {ini.nome || 'Iniciativa sem nome'}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span>mitigação autônoma</span>
                                  <button className="link-ini" onClick={() => onPromoverAcao(a)}>
                                    promover a iniciativa
                                  </button>
                                </>
                              )}
                              {a.dono_id && <><span>·</span><span>{pessoaPorId.get(a.dono_id)}</span></>}
                              {a.prazo && <><span>·</span><span className="tabular">{formatarData(a.prazo)}</span></>}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div data-rotulo="Estado derivado">
                    <span
                      className="badge"
                      data-badge={BADGE_TRATAMENTO[t.estado]}
                      title={AJUDA_TRATAMENTO[t.estado]}
                    >
                      {ROTULO_TRATAMENTO[t.estado]}
                    </span>
                    {t.estado === 'tratamento_concluido' && !situacao && (
                      <div className="lista-nota rastro-espera">
                        Esperando sua confirmação.
                      </div>
                    )}
                    {semObjetivo.has(t.risco.id) && (
                      <div
                        className="bento-lacuna rastro-quebra"
                        title="Nenhuma ação viva deste risco está dentro de uma iniciativa com objetivo. Promover a mitigação a iniciativa, ou vinculá-la a uma, fecha o elo."
                      >
                        <span aria-hidden="true">▲</span> Não sustenta objetivo
                      </div>
                    )}
                  </div>

                  <div data-rotulo="Situação declarada">
                    <select
                      className="select-filter"
                      value={situacao}
                      onChange={e => confirmarSituacao(t.risco.id, e.target.value as SituacaoRisco)}
                      aria-label={`Situação de ${nomeRisco(t.risco)}`}
                    >
                      <option value="">Sem situação</option>
                      {SITUACOES_RISCO.map(s => (
                        <option key={s} value={s}>{ROTULO_SITUACAO[s]}</option>
                      ))}
                    </select>
                    {situacao && (
                      <div className="ini-meta">
                        <span className="badge" data-badge={BADGE_SITUACAO[situacao]}>
                          {ROTULO_SITUACAO[situacao]}
                        </span>
                        {t.risco.data_situacao && (
                          <span className="tabular">{formatarData(t.risco.data_situacao)}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      <div className="bento-sub" style={{ marginTop: 'var(--sp-4)', maxWidth: '80ch' }}>
        <strong style={{ color: 'var(--ink-3)' }}>Mitigado</strong> é decisão, não cálculo.
        O estado à esquerda é derivado e auditável; a situação à direita é sua declaração —
        e só ela conta como risco mitigado no ano. <strong style={{ color: 'var(--ink-3)' }}>Obsoleto</strong> é
        a ameaça que deixou de existir sozinha, e por isso não entra nesse número.
      </div>
    </div>
  );
}
