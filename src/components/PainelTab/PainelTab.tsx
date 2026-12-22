import { useMemo, useState, type CSSProperties } from 'react';
import type { ModoRisco, StoredRiskRecord, StoredTask, Tab } from '../../types';
import { FONTES_INICIATIVA, VETORES } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import {
  impactoComprometido, marcosNoPrazo, slipMedio, wipPorDono,
  zumbis, mixPorVetor, portfolioPorOrigem, fonteVsVetor, exposicaoResidual,
  saudeObjetivos, saudeRiscos, saudeTrabalho, cadeiaQuebrada, fluxoDaCadeia, iniciativaAtiva,
  hojeISO, LIMITE_WIP, DIAS_PARA_ZUMBI, LIMITE_DEFENSIVO, type ChaveLacuna,
} from '../../lib/portfolioMetrics';
import {
  ROTULO_VETOR, ROTULO_FONTE, formatarMoeda, formatarMoedaCheia, formatarNumero, formatarPct, plural,
} from '../../lib/portfolioLabels';
import { COLUNA_CAMADA, LACUNAS, OBJETIVO_BALDE, ROTULO_CAMADA, rotuloAbrir } from '../../lib/portfolioUi';
import { baixarPortfolioCSV, baixarBackup } from '../../lib/portfolioCsv';
import { EmptyState } from '../common/EmptyState';
import { Kpi, KpiRow, type KpiProps } from '../common/Kpi';
import { CabecalhoAba } from '../common/CabecalhoAba';
import { Insight } from '../common/Insight';
import { FaixaGrupo } from '../common/FaixaGrupo';
import { FaltamDados } from '../common/FaltamDados';
import { faltamDadosDoPainel } from '../../lib/faltamDados';
import { SankeyCadeia } from './SankeyCadeia';
import { Dobra } from '../common/Dobra';
import { Historico } from '../common/Historico';

interface PainelTabProps {
  records: StoredRiskRecord[];
  pf: UsePortfolio;
  /**
   * Tarefas livres E mitigações — são a mesma tabela. Vêm do `App`, que passou
   * a ser dono do `useTasks`: sem isso o Painel não conseguia responder
   * "quantas ações eu tenho", porque a aba Tarefas não está montada aqui.
   */
  tarefas: StoredTask[];
  /** `modo` diz em que leitura a aba Riscos abre; sem ele, a última usada. */
  onIrPara: (tab: Tab, recorte?: string, modo?: ModoRisco) => void;
}

/** Abaixo desta fração os marcos estão fora do prazo, e o número leva o alerta. */
const PRAZO_ACEITAVEL = 0.7;

/**
 * Painel de direção: o que decidir hoje e onde a cadeia quebra. Fica aqui só o
 * que muda uma decisão da semana; a explicação mora na dica de cada linha, e o
 * que se lê de vez em quando (origem × vetor, atividade) nasce recolhido. O que
 * outra tela já responde não se repete: carga em Pessoas, tratamento dos riscos
 * na Análise, impacto por objetivo no Plano.
 */
export function PainelTab({ records, pf, tarefas, onIrPara }: PainelTabProps) {
  const { portfolio, loading } = pf;
  const { objetivos, krs, iniciativas, marcos, medicoes, acoes_risco, pessoas } = portfolio;
  const [baixando, setBaixando] = useState(false);
  const [erroBackup, setErroBackup] = useState<string | null>(null);

  async function handleBackup() {
    setBaixando(true);
    setErroBackup(null);
    try {
      await baixarBackup();
    } catch (e) {
      setErroBackup(e instanceof Error ? e.message : 'Falha ao gerar o backup.');
    } finally {
      setBaixando(false);
    }
  }

  const hoje = useMemo(() => new Date(), []);
  const hojeStr = hojeISO(hoje);
  const ano = Number(hojeStr.slice(0, 4));

  const impacto = useMemo(() => impactoComprometido(iniciativas, objetivos), [iniciativas, objetivos]);
  const prazo = useMemo(() => marcosNoPrazo(marcos, hoje), [marcos, hoje]);
  const slip = useMemo(() => slipMedio(marcos), [marcos]);
  const wip = useMemo(() => wipPorDono(iniciativas, pessoas), [iniciativas, pessoas]);
  const parados = useMemo(() => zumbis(iniciativas, marcos, hoje), [iniciativas, marcos, hoje]);
  const mix = useMemo(() => mixPorVetor(iniciativas), [iniciativas]);
  const origem = useMemo(() => portfolioPorOrigem(iniciativas), [iniciativas]);
  const matriz = useMemo(() => fonteVsVetor(iniciativas), [iniciativas]);
  const exposicao = useMemo(() => exposicaoResidual(records), [records]);

  // Só as combinações que existem, na ordem em que a matriz será lida. Uma
  // grade 4×3 fixa mostraria nove células vazias e esconderia as três cheias.
  const fontesUsadas = useMemo(
    () => FONTES_INICIATIVA.filter(f => matriz.some(c => c.fonte === f && c.iniciativas > 0)),
    [matriz],
  );
  const vetoresUsados = useMemo(
    () => VETORES.filter(v => matriz.some(c => c.vetor === v && c.iniciativas > 0)),
    [matriz],
  );
  const celula = (f: string, v: string) =>
    matriz.find(c => c.fonte === f && c.vetor === v)?.iniciativas ?? 0;

  /* ---- A cadeia ---- */

  const saudeObj = useMemo(() => saudeObjetivos(objetivos, medicoes, krs), [objetivos, medicoes, krs]);
  const saudeRis = useMemo(
    () => saudeRiscos(records, acoes_risco, iniciativas, ano),
    [records, acoes_risco, iniciativas, ano],
  );
  const saudeTra = useMemo(() => saudeTrabalho(tarefas, hojeStr), [tarefas, hojeStr]);

  const lacunas = useMemo(() => cadeiaQuebrada({
    objetivos, iniciativas, marcos, riscos: records, acoes: acoes_risco,
    trabalho: tarefas, hoje,
  }), [objetivos, iniciativas, marcos, records, acoes_risco, tarefas, hoje]);

  /**
   * O balde da migração é objetivo de verdade no banco, e a métrica pura está
   * certa em contá-lo como descoberto. Mas ele é temporário e a resposta certa
   * é excluí-lo, não pendurar iniciativa nele — como lacuna seria uma cobrança
   * que ninguém deve atender. A TELA o separa, e não a métrica, para não enfiar
   * uma string mágica dentro de uma função de domínio.
   */
  const balde = useMemo(
    () => new Set(objetivos.filter(o => o.descricao === OBJETIVO_BALDE).map(o => o.id)),
    [objetivos],
  );
  /** O que o Sankey desenha. Mesma entrada e mesma régua das lacunas. */
  const fluxo = useMemo(() => fluxoDaCadeia({
    objetivos, iniciativas, marcos, riscos: records, acoes: acoes_risco, trabalho: tarefas, hoje,
  }, { objetivosForaDaConta: balde }), [objetivos, iniciativas, marcos, records, acoes_risco, tarefas, hoje, balde]);

  const lacunasAbertas = useMemo(() => {
    return lacunas
      .map(l => (l.chave === 'objetivo_sem_iniciativa' && balde.size > 0
        ? { ...l, ids: l.ids.filter(id => !balde.has(id)) }
        : l))
      .map(l => ({ ...l, n: l.ids.length }))
      .filter(l => l.n > 0)
      // Do maior para o menor; empate mantém a ordem da cadeia (sort estável).
      .sort((a, b) => b.n - a.n);
  }, [lacunas, balde]);

  /** Para onde a lacuna leva: a aba da camada, com o recorte (em Riscos, a Tabela). */
  function irParaLacuna(chave: ChaveLacuna) {
    onIrPara(LACUNAS[chave].destino, chave);
  }

  /**
   * Quantos elos soltos há no total — a soma das lacunas abertas, a mesma
   * régua do Sankey e da lista. É o que o título afirma. Um item pode aparecer
   * em duas lacunas (a iniciativa sem marco que também está parada), e aqui
   * cada lacuna conta uma vez, como na lista.
   */
  const elosSoltos = lacunasAbertas.reduce((soma, l) => soma + l.n, 0);
  const maiorLacuna = Math.max(1, ...lacunasAbertas.map(l => l.n));

  /**
   * "Comece por aqui": o maior bloco de elos soltos, com a fatia que ele fecha.
   * Só afirma o que a lista já provou — nenhuma ligação causal com a exposição.
   */
  const maior = lacunasAbertas[0];
  const frase = maior && LACUNAS[maior.chave].comece(maior.n);
  const comeceAqui = maior && (
    <Insight acao={{ rotulo: rotuloAbrir(maior.chave, maior.n), onClick: () => irParaLacuna(maior.chave) }}>
      {frase.antes}<b>{frase.alvo}</b>{frase.depois}{' '}
      Fecha <b>{Math.round((maior.n / elosSoltos) * 100)}%</b> dos elos.
    </Insight>
  );

  const faltam = useMemo(() => faltamDadosDoPainel({
    objetivos, krs, medicoes, iniciativas, marcos, pessoas, riscos: records,
  }), [objetivos, krs, medicoes, iniciativas, marcos, pessoas, records]);

  const ativasN = useMemo(() => iniciativas.filter(iniciativaAtiva).length, [iniciativas]);

  /**
   * Número sem dado não ocupa lugar: a falta está em "Faltam dados", que leva a
   * quem preenche, e o número volta sozinho com o primeiro valor. O apoio diz
   * sempre sobre quantos ele fala — a soma parcial não passa por total.
   */
  const numeros: KpiProps[] = [];
  if (prazo.pct != null) {
    const { replanejados, diasMedioDosReplanejados } = slip;
    numeros.push({
      label: 'Marcos no prazo', valor: formatarPct(prazo.pct), sub: `${prazo.noPrazo} de ${prazo.total}`,
      acento: prazo.pct < PRAZO_ACEITAVEL ? 'critico' : 'brand',
      title: `Medidos contra a data original.${replanejados > 0
        ? ` ${plural(replanejados, 'replanejado', 'replanejados')}, +${formatarNumero(diasMedioDosReplanejados, 0)} dias em média.` : ''}`,
      onClick: () => onIrPara('iniciativas'),
    });
  }
  if (parados.length > 0) {
    numeros.push({
      label: parados.length === 1 ? 'Iniciativa parada' : 'Iniciativas paradas',
      valor: parados.length, sub: `há ${DIAS_PARA_ZUMBI}+ dias`,
      title: `Em execução, sem marco movimentado há mais de ${DIAS_PARA_ZUMBI} dias.`,
      onClick: () => onIrPara('iniciativas', 'iniciativa_parada'),
    });
  }
  const maisCarregado = wip[0];
  if (maisCarregado) {
    const acima = wip.filter(w => w.acimaDoLimite).length;
    const { pessoa, nome, wip: n, acimaDoLimite } = maisCarregado;
    numeros.push({
      label: `${n === 1 ? 'Iniciativa' : 'Iniciativas'} ${pessoa ? `com ${nome}` : 'sem dono'}`,
      valor: n, sub: acimaDoLimite ? `o limite é ${LIMITE_WIP}` : 'em execução',
      acento: acimaDoLimite ? 'critico' : 'brand',
      title: `Iniciativas em execução ao mesmo tempo.${acima > 0 ? ` ${plural(acima, 'pessoa', 'pessoas')} acima do limite de ${LIMITE_WIP}.` : ''}`,
      onClick: () => onIrPara('pessoas'),
    });
  }
  if (saudeRis.prontosParaFechar > 0) {
    numeros.push({
      label: saudeRis.prontosParaFechar === 1 ? 'Risco pronto para fechar' : 'Riscos prontos para fechar',
      valor: saudeRis.prontosParaFechar,
      title: 'Toda mitigação viva concluiu; falta declarar a ameaça derrubada.',
      // A Fila é onde se declara o risco mitigado.
      onClick: () => onIrPara('registro', undefined, 'fila'),
    });
  }
  if (saudeObj.prontosParaAtingir.length > 0) {
    const n = saudeObj.prontosParaAtingir.length;
    numeros.push({
      label: n === 1 ? 'Objetivo pronto para atingir' : 'Objetivos prontos para atingir', valor: n,
      title: 'Todo KR chegou à meta; falta declarar o objetivo atingido.',
      onClick: () => onIrPara('objetivos'),
    });
  }
  if (impacto.semValor < ativasN) {
    numeros.push({
      label: 'Valor em jogo', valor: formatarMoeda(impacto.total), sub: `${ativasN - impacto.semValor} de ${ativasN} com valor`,
      title: `${formatarMoedaCheia(impacto.total)} nas iniciativas ativas.`,
    });
  }
  if (exposicao.semValor < exposicao.riscos) {
    numeros.push({
      label: 'Exposição aberta', valor: formatarMoeda(exposicao.total),
      sub: `${exposicao.riscos - exposicao.semValor} de ${exposicao.riscos} com valor`, acento: 'critico',
      title: `${formatarMoedaCheia(exposicao.total)} nos riscos nem mitigados, nem obsoletos, nem descartados.`,
    });
  }

  if (loading && iniciativas.length === 0 && objetivos.length === 0) {
    return (
      <div className="tab-page-lg">
        <div className="app-loading" role="status" aria-label="Carregando o painel…">
          <div className="skeleton-kpis">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-kpi" />)}
          </div>
        </div>
      </div>
    );
  }

  if (iniciativas.length === 0 && objetivos.length === 0) {
    return (
      <div className="tab-page-lg">
        <CabecalhoAba aba="painel" titulo="Painel" subtitulo="O portfólio ainda não tem nada para medir" />
        <div className="card">
          <EmptyState
            message="Nenhum objetivo e nenhuma iniciativa cadastrados"
            hint="O painel lê objetivos, iniciativas e marcos. Comece cadastrando um objetivo — ou extraia os planos de ação dos riscos pela Triagem."
            action={{ label: 'Abrir o Plano', onClick: () => onIrPara('objetivos') }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-lg">
      <CabecalhoAba
        aba="painel"
        titulo={elosSoltos > 0 ? (
          <>
            <em>{plural(elosSoltos, 'elo solto', 'elos soltos')}</em>{' '}
            {elosSoltos === 1 ? 'trava' : 'travam'} a cadeia
          </>
        ) : 'Nenhum elo solto na cadeia'}
        subtitulo={(
          <>
            {plural(objetivos.length, 'objetivo', 'objetivos')},{' '}
            {plural(iniciativas.length, 'iniciativa', 'iniciativas')},{' '}
            {/* A mesma régua da cadeia e da aba Registro: linha em branco não
                é risco mapeado. */}
            {plural(saudeRis.total, 'risco', 'riscos')} e{' '}
            {plural(saudeTra.aFazer + saudeTra.emAndamento, 'tarefa aberta', 'tarefas abertas')}.
            {lacunasAbertas.length > 0 && <> {plural(lacunasAbertas.length, 'tipo de falha', 'tipos de falha')}, ordenados pelo tamanho.</>}
          </>
        )}
        ocasionais={{
          rotulo: 'Exportar',
          ocupado: baixando ? 'Gerando backup…' : undefined,
          acoes: [
            { rotulo: 'Imprimir', onClick: () => window.print(), ajuda: 'Imprime este painel em uma folha, sem menu e sem botões.' },
            {
              rotulo: '↓ CSV do portfólio',
              onClick: () => baixarPortfolioCSV({ iniciativas, objetivos, pessoas, marcos, acoes: acoes_risco }),
              desabilitada: iniciativas.length === 0,
              ajuda: 'Uma linha por iniciativa, com objetivo, marcos e riscos cobertos.',
            },
            {
              rotulo: '↓ Backup completo',
              onClick: () => { void handleBackup(); },
              ajuda: 'Dump completo: riscos, tarefas e todas as tabelas do portfólio.',
            },
          ],
        }}
        faixa={comeceAqui}
      />

      {erroBackup && (
        <div className="error-banner sem-impressao">
          <span>{erroBackup}</span>
          <button className="error-banner-dismiss" onClick={() => setErroBackup(null)} aria-label="Fechar aviso">×</button>
        </div>
      )}

      {numeros.length > 0 && (
        <KpiRow linha>
          {numeros.map(n => <Kpi key={n.label} {...n} />)}
        </KpiRow>
      )}

      {/* O que está solto, ao lado do que falta preencher: as duas listas de
          pendência da tela, no mesmo idioma de linha que leva a quem resolve. */}
      <div className="painel-topo">
        <section className="card quebra" aria-labelledby="quebra-titulo">
          <FaixaGrupo
            como="h2"
            cor={elosSoltos > 0 ? 'alerta' : 'objetivo'}
            titulo={<span id="quebra-titulo">Onde a cadeia quebra</span>}
            contagem={elosSoltos}
            icone={<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14.5H1Z" fill="currentColor" /></svg>}
            direita={elosSoltos > 0 ? plural(lacunasAbertas.length, 'tipo', 'tipos') : undefined}
          />
          {lacunasAbertas.length === 0 ? (
            <p className="quebra-vazio">
              Nada solto: todo objetivo tem iniciativa, toda iniciativa tem marco, todo
              risco aberto tem tratamento e todo trabalho aberto tem dono e prazo em dia.
            </p>
          ) : (
            <ul className="quebra-lista">
              {lacunasAbertas.map(l => {
                const r = LACUNAS[l.chave];
                return (
                  <li key={l.chave}>
                    <button
                      type="button" className="quebra-linha" data-camada={r.camada}
                      title={r.ajuda} onClick={() => irParaLacuna(l.chave)}
                    >
                      <span className="quebra-camada">{ROTULO_CAMADA[r.camada]}</span>{' '}
                      <span className="quebra-titulo">{r.titulo}</span>{' '}
                      <span className="quebra-n tabular">{l.n}</span>{' '}
                      {/* A proporção entre os elos, na cor da camada: o tamanho
                          do buraco à primeira vista. */}
                      <span
                        className="quebra-barra" aria-hidden="true"
                        style={{ '--p': `${Math.max(2, Math.round((l.n / maiorLacuna) * 100))}%` } as CSSProperties}
                      />
                      <span className="quebra-abrir">{rotuloAbrir(l.chave, l.n)}<span aria-hidden="true"> →</span></span>
                      <span className="quebra-seta" aria-hidden="true">›</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <FaltamDados
          dobraNoCelular
          itens={faltam.map(f => ({
            rotulo: f.rotulo, feitos: f.feitos, total: f.total,
            onAbrir: () => (f.modo ? onIrPara(f.destino, undefined, f.modo) : onIrPara(f.destino)),
          }))}
        />
      </div>

      <section className="card painel-cadeia" aria-labelledby="cadeia-titulo">
        <SankeyCadeia fluxo={fluxo} onIrPara={onIrPara} onAbrirLacuna={irParaLacuna} />
        {/* No lugar do desenho em tela estreita: a mesma cadeia, uma camada por linha. */}
        <ul className="cadeia-curta">
          {fluxo.nos.map(({ camada, total }) => {
            const soltos = lacunasAbertas.reduce((s, l) => s + (LACUNAS[l.chave].camada === camada ? l.n : 0), 0);
            return (
              <li key={camada}>
                <button type="button" className="cadeia-curta-linha" data-camada={camada} onClick={() => onIrPara(COLUNA_CAMADA[camada].destino)}>
                  <span className="cadeia-curta-nome">{COLUNA_CAMADA[camada].nome}</span>{' '}
                  <span className="cadeia-curta-n tabular">{total}</span>{' '}
                  <span className="cadeia-curta-solto">{soltos === 0 ? 'nenhum solto' : plural(soltos, 'solto', 'soltos')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {matriz.length > 0 && (
        <Dobra
          titulo="Origem e vetor das iniciativas"
          contagem={iniciativas.length}
          resumo={origem.fatias.filter(f => f.iniciativas > 0).map(f => `${ROTULO_FONTE[f.fonte]} ${f.iniciativas}`).join(' · ')}
          cor="iniciativa"
        >
          {mix.soDefensivo && (
            <div className="form-aviso">
              {formatarPct(mix.defensivoPct)} do impacto está em evitar perda, acima do
              limite de {formatarPct(LIMITE_DEFENSIVO)}. O portfólio está só se defendendo.
            </div>
          )}
          {/* Os dois eixos são independentes: de onde a iniciativa veio não
              determina o que ela faz com o valor. */}
          <div className="matriz-wrap">
            <table className="matriz">
              <thead>
                <tr>
                  <th>Origem</th>
                  {vetoresUsados.map(v => <th key={v} className="num">{ROTULO_VETOR[v]}</th>)}
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {fontesUsadas.map(f => (
                  <tr key={f}>
                    <th scope="row">{ROTULO_FONTE[f]}</th>
                    {vetoresUsados.map(v => (
                      <td key={v} className="num" data-vazio={celula(f, v) === 0 || undefined}>{celula(f, v)}</td>
                    ))}
                    <td className="num total">{vetoresUsados.reduce((s, v) => s + celula(f, v), 0)}</td>
                  </tr>
                ))}
                <tr className="matriz-total">
                  <th scope="row">Total</th>
                  {vetoresUsados.map(v => (
                    <td key={v} className="num">{fontesUsadas.reduce((s, f) => s + celula(f, v), 0)}</td>
                  ))}
                  <td className="num total">{iniciativas.length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Dobra>
      )}

      <Dobra titulo="Atividade recente" resumo="as 20 últimas mudanças e de quem são">
        <Historico
          limite={20}
          vazio="Nenhuma alteração registrada ainda. O histórico começa a contar a partir de agora."
        />
      </Dobra>
    </div>
  );
}
