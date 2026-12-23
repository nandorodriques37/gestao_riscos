import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AcaoRisco, Iniciativa, Objetivo, Pessoa, StoredRiskRecord } from '../../types';
import { ROTULO_TIER } from '../../lib/calculations';
import { FILTRO_VAZIO, linhasDeRisco, noFiltro, porCriticidade, type FiltroRiscos, type LinhaRisco } from '../../lib/linhasDeRisco';
import { formatarNumero, plural } from '../../lib/portfolioLabels';
import { andamentoDoTratamento } from '../../lib/portfolioMetrics';
import { Criticidade } from '../common/Criticidade';
import { EmptyState } from '../common/EmptyState';
import { EstadoTarefa } from '../common/EstadoTarefa';
import { BarraRiscos } from '../RegistroTab/BarraRiscos';
import { barrasPor, CAMPO, FAIXAS, noClique, nomeDoClique, quemConcentra, type Barra, type CampoDaAnalise, type Clique } from './analise';
import { CriticidadeDonut } from './CriticidadeDonut';
import { Heatmap } from './Heatmap';

interface GraficosTabProps {
  records: StoredRiskRecord[];
  acoes: AcaoRisco[];
  iniciativas: Iniciativa[];
  objetivos: Objetivo[];
  pessoas: Pessoa[];
  filtro: FiltroRiscos;
  onFiltro: (f: FiltroRiscos) => void;
  onAbrirRisco: (id: string) => void;
  /** O cabeçalho dos três modos, que o `App` monta; daqui vão só os textos. */
  cabecalho: (titulo: ReactNode, subtitulo: string) => ReactNode;
}

/**
 * Onde os riscos se concentram. Todo gráfico conta riscos e é um botão: clicar
 * recorta os outros e mostra os nomes, que é onde a leitura vira decisão.
 */
export function GraficosTab({
  records, acoes, iniciativas, objetivos, pessoas, filtro, onFiltro, onAbrirRisco, cabecalho,
}: GraficosTabProps) {
  const [clique, setClique] = useState<Clique | null>(null);
  const linhas = useMemo(
    () => linhasDeRisco(records, acoes, iniciativas, objetivos, pessoas).sort(porCriticidade),
    [records, acoes, iniciativas, objetivos, pessoas],
  );
  const base = linhas.filter(l => noFiltro(l, filtro));
  const vistas = clique ? base.filter(l => noClique(l, clique)) : base;
  const criticos = linhas.filter(l => l.tier === 'critico');
  const nomeClicado = clique && nomeDoClique(clique);
  const clicar = (c: Clique) => setClique(nomeDoClique(c) === nomeClicado ? null : c);
  // O clique vale dentro do recorte em que foi dado: mudar o filtro o solta.
  const filtrar = (f: FiltroRiscos) => { setClique(null); onFiltro(f); };

  return (
    <div className="tab-page-lg">
      {cabecalho(
        linhas.length === 0 ? 'Análise de riscos' : criticos.length === 0 ? 'Nenhum risco crítico' : (
          <>
            <em>{plural(criticos.length, 'risco crítico', 'riscos críticos')}</em>
            {`, ${criticos.filter(l => (l.risco.probab ?? 0) >= 4).length} com probabilidade 4 ou 5`}
          </>
        ),
        linhas.length === 0
          ? 'A distribuição aparece com o primeiro risco descrito.'
          : `${linhas.filter(l => l.score != null).length} de ${linhas.length} com nota · criticidade = probabilidade × impacto`,
      )}
      {linhas.length === 0 ? (
        <EmptyState
          message="Nenhum risco mapeado"
          hint="A Análise mostra onde os riscos se concentram. Descreva o primeiro em “+ Novo risco” e dê a nota P × I."
        />
      ) : (
        <div className="rol-pagina">
          <BarraRiscos linhas={linhas} filtro={filtro} onFiltro={filtrar} />
          {vistas.length === 0 ? (
            <section className="card">
              <EmptyState
                message="Nenhum risco com esses filtros" hint="Limpe a busca ou escolha outro estado."
                action={{ label: 'Limpar filtros', onClick: () => filtrar(FILTRO_VAZIO) }}
              />
            </section>
          ) : (
            <>
              {nomeClicado && (
                <Nomes key={nomeClicado} titulo={nomeClicado} linhas={vistas} onAbrirRisco={onAbrirRisco} onLimpar={() => setClique(null)} />
              )}
              <div className="grid-heat">
                <Heatmap records={vistas.map(l => l.risco)} onCellClick={(probab, impact) => clicar({ tipo: 'celula', probab, impact })} />
                <div className="analise-lado">
                  <CriticidadeDonut
                    linhas={vistas} ativa={clique?.tipo === 'criticidade' ? clique.valor : null}
                    onFaixa={valor => clicar({ tipo: 'criticidade', valor })}
                  />
                  <Fatos linhas={vistas} iniciativas={iniciativas} />
                </div>
              </div>
              <Concentracao linhas={vistas} clique={clique} onClicar={clicar} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

const NOMES_A_VISTA = 8;

/** Os riscos do que foi clicado, sob os filtros: cada nome abre o risco. */
function Nomes({ titulo, linhas, onAbrirRisco, onLimpar }: {
  titulo: string;
  linhas: LinhaRisco[];
  onAbrirRisco: (id: string) => void;
  onLimpar: () => void;
}) {
  const [todos, setTodos] = useState(false);
  const cartao = useRef<HTMLElement>(null);
  // A barra clicada pode estar uma tela abaixo: a resposta vem à vista, e o foco
  // do teclado com ela.
  useEffect(() => {
    cartao.current?.focus({ preventScroll: true });
    cartao.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <section ref={cartao} tabIndex={-1} className="card analise-nomes" aria-label={`Riscos: ${titulo}`}>
      <div className="analise-nomes-topo">
        <h2 className="section-title">{titulo} · {plural(linhas.length, 'risco', 'riscos')}</h2>
        <button type="button" className="btn btn-ghost" onClick={onLimpar}>Limpar ×</button>
      </div>
      <ul className="rol-lista">
        {(todos ? linhas : linhas.slice(0, NOMES_A_VISTA)).map(l => (
          <li key={l.risco.id}>
            <button type="button" className="analise-nome" onClick={() => onAbrirRisco(l.risco.id)}>
              <span>{l.nome}</span>
              <span>{l.score == null ? <span className="analise-sem-nota">sem nota</span> : <Criticidade tier={l.tier} valor={l.score} />}</span>
              <span>{l.forma ? <EstadoTarefa estado={l.forma} rotulo={l.tratamento} /> : l.tratamento}</span>
            </button>
          </li>
        ))}
      </ul>
      {!todos && linhas.length > NOMES_A_VISTA && (
        <div className="rol-mais links-curtos">
          e mais {linhas.length - NOMES_A_VISTA} · <button type="button" className="link-ini" onClick={() => setTodos(true)}>ver todos</button>
        </div>
      )}
    </section>
  );
}

function Fatos({ linhas, iniciativas }: { linhas: LinhaRisco[]; iniciativas: Iniciativa[] }) {
  const notas = linhas.flatMap(l => l.score ?? []);
  const plano = andamentoDoTratamento(linhas.flatMap(l => l.caminhos.map(c => c.acao)), iniciativas);
  return (
    <dl className="card analise-fatos">
      <div>
        <dt>Nota média</dt>
        <dd className="tabular">{formatarNumero(notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null, 1)}</dd>
      </div>
      <div>
        <dt>Ações concluídas</dt>
        <dd className="tabular">{plano.total === 0 ? '—' : <>{plano.concluidas}<small> de {plano.total}</small></>}</dd>
      </div>
      <div>
        <dt>Sem nota, fora do mapa</dt>
        <dd className="tabular">{linhas.length - notas.length}<small> de {linhas.length}</small></dd>
      </div>
    </dl>
  );
}

/** Quatro divisões do mesmo recorte, com uma frase só: quem concentra. */
function Concentracao({ linhas, clique, onClicar }: { linhas: LinhaRisco[]; clique: Clique | null; onClicar: (c: Clique) => void }) {
  const por = {
    area: barrasPor(linhas, 'area'),
    categoria: barrasPor(linhas, 'categoria'),
    recurso: barrasPor(linhas, 'recurso'),
    rotina: barrasPor(linhas, 'rotina'),
  };
  const lider = quemConcentra([por.area, por.categoria, por.rotina], linhas.length);
  const grafico = (campo: CampoDaAnalise) => (
    <Barras campo={campo} barras={por[campo]} ativa={clique?.tipo === campo ? clique.valor : null} onBarra={valor => onClicar({ tipo: campo, valor })} />
  );
  return (
    <section className="card">
      <div className="section-header-row">
        <div>
          <h2 className="section-title">
            {lider
              ? `${lider.nome} tem ${lider.total} dos ${linhas.length} riscos${lider.faixas.critico > 0 ? `, ${plural(lider.faixas.critico, 'crítico', 'críticos')}` : ''}`
              : 'Riscos por área, categoria, recurso e rotina'}
          </h2>
          <div className="section-subtitle">Número de riscos em cada faixa de criticidade · clique numa barra para ver os nomes</div>
        </div>
        <div className="color-legend-row">
          {FAIXAS.map(f => <div key={f} className="color-legend-item"><span className="color-legend-swatch" data-tier={f} />{ROTULO_TIER[f]}</div>)}
        </div>
      </div>
      <div className="analise-colunas">
        <div>{grafico('area')}{grafico('categoria')}{grafico('recurso')}</div>
        <div>{grafico('rotina')}</div>
      </div>
    </section>
  );
}

function Barras({ campo, barras, ativa, onBarra }: {
  campo: CampoDaAnalise;
  barras: Barra[];
  /** O valor clicado neste gráfico; `null` = nenhum (vazio é a barra do campo em branco). */
  ativa: string | null;
  onBarra: (valor: string) => void;
}) {
  const id = useId();
  const maior = Math.max(...barras.map(b => b.total));
  return (
    <div role="group" aria-labelledby={id} className="analise-grafico">
      <h3 id={id} className="analise-titulo">{CAMPO[campo].rotulo}</h3>
      <div className="bar-list tight">
        {barras.map(b => {
          const partes = FAIXAS.filter(f => b.faixas[f] > 0);
          const frase = partes.map(f => `${ROTULO_TIER[f]} ${b.faixas[f]}`).join(', ');
          return (
            <button
              key={b.valor} type="button" className="bar-row" aria-pressed={ativa === b.valor} title={`${b.nome}: ${frase}`}
              aria-label={`${b.nome}: ${plural(b.total, 'risco', 'riscos')} (${frase}). Clique para ver os nomes.`}
              onClick={() => onBarra(b.valor)}
            >
              <div className="bar-head">
                <span className="bar-name">{b.nome}</span>
                <span className="bar-meta">
                  {b.faixas.critico > 0 ? plural(b.faixas.critico, 'crítico', 'críticos') : b.faixas.null > 0 && `${b.faixas.null} sem nota`}
                </span>
                <span className="bar-score">{b.total}</span>
              </div>
              <div className="bar-track">
                <div className="stack-fill-wrap" style={{ width: `${Math.max(3, (b.total / maior) * 100)}%` }}>
                  {partes.map(f => <div key={f} className="stack-parte" data-tier={f} style={{ width: `${(b.faixas[f] / b.total) * 100}%` }} />)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
