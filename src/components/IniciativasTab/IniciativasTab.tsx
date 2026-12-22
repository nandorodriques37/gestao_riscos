import { useSessionState } from '../../hooks/useSessionState';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Iniciativa, Marco, StoredRiskRecord, Tab } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { iniciativaAtiva, saudeIniciativas, zumbis, hojeISO } from '../../lib/portfolioMetrics';
import { lerAutor } from '../../lib/autor';
import { chaveDoNome } from '../../lib/nomes';
import { ROTULO_STATUS_INICIATIVA, formatarNota, plural } from '../../lib/portfolioLabels';
import { iniciativasSemKr, ritmosDoPlano } from '../../lib/planoKr';
import { RECORTE_SEM_KR } from '../../lib/recortes';
import {
  agruparLinhas, comecePorAqui, linhasDasIniciativas, ordenarLinhas, subtituloDaLista,
  type AgrupamentoIni, type LinhaIniciativa, type OrdemIni,
} from './iniciativasUi';
import { IniciativasLista, type KrDaFaixa } from './IniciativasLista';
import { MatrizIniciativas } from './MatrizIniciativas';
import { filaDePrioridade, nomeDoItem, subtituloDaMatriz, tituloDaMatriz } from './matriz';
import { ReplanejarModal } from './ReplanejarModal';
import { VinculoKrModal } from '../ObjetivosTab/VinculoKrModal';
import { MarcoQuadrado } from './MarcoQuadrado';
import { MarcoModal } from './MarcoModal';
import './iniciativas.css';
import { OBJETIVO_BALDE } from '../../lib/portfolioUi';
import { CabecalhoAba, type Vista } from '../common/CabecalhoAba';
import { EmptyState } from '../common/EmptyState';
import { FaltamDados } from '../common/FaltamDados';
import { Insight } from '../common/Insight';
import { RecorteContext } from '../common/recorte';
import { faltamDadosDasIniciativas } from '../../lib/faltamDados';
import { useConfirmacao } from '../common/Confirmacao';
import { IniciativaDetalhe } from './IniciativaDetalhe';
import { IniciativaModal } from './IniciativaModal';

interface IniciativasTabProps {
  novoObjetivoId?: string | null;
  onNovaIniciativaFechada?: () => void;
  idsDoRecorte?: Set<string> | null;
  /** A chave do recorte que `idsDoRecorte` resolveu. */
  recorte?: string | null;
  riscos: StoredRiskRecord[];
  pf: UsePortfolio;
  selecionada: string | null;
  onSelecionar: (id: string | null) => void;
  onAbrirRisco: (id: string) => void;
  onIrPara: (tab: Tab) => void;
  /** A vista que o endereço pede: vale na chegada, até a pessoa trocar. */
  vistaPedida?: string | null;
  onMudarVista?: (vista: VistaIniciativas) => void;
}

/** O portfólio para trabalhar nele, e a mesma nota no gráfico, para decidir por onde começar. */
export type VistaIniciativas = 'lista' | 'matriz';
const VISTAS: readonly Vista<VistaIniciativas>[] = [
  { id: 'lista', rotulo: 'Lista', ajuda: 'O portfólio: uma linha por iniciativa, com o KR, os marcos e o fim planejado.' },
  { id: 'matriz', rotulo: 'Matriz', ajuda: 'A prioridade: esforço × impacto e a fila na ordem da nota.' },
];

const AGRUPAMENTOS: { chave: AgrupamentoIni; label: string }[] = [
  { chave: 'objetivo', label: 'Objetivo' },
  { chave: 'dono', label: 'Responsável' },
  { chave: 'origem', label: 'Origem' },
  { chave: 'recurso', label: 'Recurso' },
];

const ORDENS: { chave: OrdemIni; label: string }[] = [
  { chave: 'prioridade', label: 'Prioridade' },
  { chave: 'prazo', label: 'Próximo marco' },
  { chave: 'nome', label: 'Nome' },
];

/**
 * Visões salvas: os recortes que alguém faz toda semana, a um clique. "Todas"
 * é a ausência de visão. Os selects de objetivo, responsável e situação
 * continuam existindo, dobrados atrás de "Filtros" — "Sem dono" mora lá.
 */
type Visao = '' | 'minhas' | 'fim_vencido' | 'paradas' | 'sem_kr' | 'trimestre';
const VISOES: { chave: Exclude<Visao, ''>; label: string; title: string }[] = [
  { chave: 'minhas', label: 'Minhas', title: 'As iniciativas de que você é responsável' },
  { chave: 'fim_vencido', label: 'Fim vencido', title: 'Abertas com o fim planejado já no passado' },
  { chave: 'paradas', label: 'Paradas', title: 'Ativas sem nenhuma mudança há muito tempo — a mesma régua do Painel' },
  { chave: 'sem_kr', label: 'Sem KR', title: 'Abertas que não movem nenhum KR do próprio objetivo' },
  { chave: 'trimestre', label: 'Este trimestre', title: 'Com fim planejado dentro do trimestre corrente' },
];
const VISOES_VALIDAS = new Set<string>(VISOES.map(v => v.chave));

/** Primeiro e último dia do trimestre da data, no formato das datas do app. */
function trimestreDe(iso: string): { ini: string; fim: string } {
  const ano = iso.slice(0, 4);
  const mes = Number(iso.slice(5, 7));
  const primeiro = Math.floor((mes - 1) / 3) * 3 + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  // '31' serve de teto inclusivo mesmo nos meses de 30 dias — é comparação de texto.
  return { ini: `${ano}-${pad(primeiro)}-01`, fim: `${ano}-${pad(primeiro + 2)}-31` };
}

export function IniciativasTab({
  riscos, pf, selecionada, onSelecionar, onAbrirRisco, onIrPara, novoObjetivoId, onNovaIniciativaFechada,
  idsDoRecorte, recorte, vistaPedida, onMudarVista,
}: IniciativasTabProps) {
  const { portfolio, loading, error, clearError, createEntidade, patchEntidade, deleteEntidade, replanejar } = pf;
  const { objetivos, iniciativas, marcos, acoes_risco, pessoas, krs, medicoes } = portfolio;

  const [agrupamento, setAgrupamento] = useSessionState<AgrupamentoIni>('iniciativas.grupo', 'objetivo');
  const [busca, setBusca] = useSessionState('iniciativas.busca', '');
  const [situacao, setSituacao] = useSessionState('iniciativas.situacao', 'todas');
  const [objetivoFiltro, setObjetivoFiltro] = useSessionState('iniciativas.objetivo', '');
  const [donoFiltro, setDonoFiltro] = useSessionState('iniciativas.dono', '');
  const [ordem, setOrdem] = useSessionState<OrdemIni>('iniciativas.ordem', 'prioridade');
  const [recolhidos, setRecolhidos] = useSessionState<string[]>('iniciativas.recolhidos', []);
  // As encerradas esperam fechadas no fim; quando são tudo o que o filtro
  // deixou, já vêm abertas. São duas escolhas: fechar numa não fecha na outra.
  const [encerradasAbertas, setEncerradasAbertas] = useSessionState('iniciativas.encerradas', false);
  const [soEncerradasFechadas, setSoEncerradasFechadas] = useState(false);
  const [posicao, setPosicao] = useSessionState('iniciativas.posicao', 0);
  const [visaoSalva, setVisao] = useSessionState<Visao>('iniciativas.visao', '');
  // Visão de antes da troca (Em risco, Sem dono) vira Todas, não um filtro invisível.
  const visao: Visao = VISOES_VALIDAS.has(visaoSalva) ? visaoSalva : '';
  const [filtrosAbertos, setFiltrosAbertos] = useSessionState('iniciativas.filtros', false);
  const [vista, setVista] = useSessionState<VistaIniciativas>('iniciativas.vista', 'lista');
  // O endereço manda na chegada: o link da antiga Priorização e a paleta pedem a
  // Matriz; um recorte é lista de trabalho, e sem outro pedido abre a Lista.
  const pedido: VistaIniciativas | null = vistaPedida === 'matriz' ? 'matriz' : recorte ? 'lista' : null;
  const [pedidoLido, setPedidoLido] = useState<VistaIniciativas | null>(null);
  if (pedido !== pedidoLido) {
    setPedidoLido(pedido);
    if (pedido) trocarVista(pedido);
  }
  /** A posição guardada é a da vista em que se abriu a iniciativa: a outra começa do topo. */
  function trocarVista(v: VistaIniciativas) {
    if (v === vista) return;
    setVista(v);
    setPosicao(0);
  }
  const naMatriz = vista === 'matriz';
  const ultimoAberto = useRef<string | null>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const buscaRef = useRef<HTMLInputElement>(null);

  // "/" leva à busca, como em qualquer lista que se usa todo dia. Só quando a
  // lista está montada e o foco não está num campo — ali a barra é texto.
  useEffect(() => {
    if (selecionada) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable)) return;
      e.preventDefault();
      buscaRef.current?.focus();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecionada]);
  useLayoutEffect(() => {
    if (selecionada) {
      ultimoAberto.current = selecionada;
      window.scrollTo({ top: 0 });
      tituloRef.current?.focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: posicao });
      // O foco volta à linha uma vez, na volta: trocar de vista depois não o tira de onde está.
      if (ultimoAberto.current) {
        document.getElementById(`iniciativa-${ultimoAberto.current}`)?.focus({ preventScroll: true });
        ultimoAberto.current = null;
      }
    }
  }, [selecionada, loading, posicao]);
  // A barra é fixa e muda de altura (quebra, "Filtros" aberto): o cabeçalho das
  // colunas para logo abaixo dela, então a altura vai para `--ini-barra-h`.
  const medirBarra = useCallback((barra: HTMLDivElement | null) => {
    const pagina = barra?.parentElement;
    if (!barra || !pagina || typeof ResizeObserver === 'undefined') return;
    const medir = () => pagina.style.setProperty('--ini-barra-h', `${barra.offsetHeight}px`);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(barra);
    return () => observador.disconnect();
  }, []);
  function abrir(id: string) { setPosicao(window.scrollY); onSelecionar(id); }
  function limparFiltros() { setBusca(''); setSituacao('todas'); setObjetivoFiltro(''); setDonoFiltro(''); setVisao(''); }
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Iniciativa | null>(null);
  /** As iniciativas do lote aberto; null = modal fechado. */
  const [replanejando, setReplanejando] = useState<Iniciativa[] | null>(null);
  const [escolhendoKr, setEscolhendoKr] = useState<Iniciativa | null>(null);
  /** Marco que abriu o modal pelo "definir data →" da linha. */
  const [marcoSemData, setMarcoSemData] = useState<Marco | null>(null);
  const [confirmar, dialogoConfirmacao] = useConfirmacao();
  const avisoDoRecorte = useContext(RecorteContext);

  const objetivoPorId = useMemo(() => new Map(objetivos.map(o => [o.id, o])), [objetivos]);
  const saude = useMemo(() => saudeIniciativas(iniciativas, marcos), [iniciativas, marcos]);
  const atencao = useMemo(() => new Set([...saude.semMarco, ...saude.atrasadas].map(i => i.id)), [saude]);
  // Parada é a mesma régua do Painel (`zumbis`): o título não pode contar uma
  // coisa que o tile de lá chama de outra.
  const diasParada = useMemo(
    () => new Map(zumbis(iniciativas, marcos, new Date()).map(z => [z.iniciativa.id, z.diasParado])),
    [iniciativas, marcos],
  );
  const idsSemKr = useMemo(() => new Set(iniciativasSemKr(iniciativas, krs).map(i => i.id)), [iniciativas, krs]);
  const hojeStr = hojeISO();
  const linhas = useMemo(
    () => linhasDasIniciativas({ iniciativas, objetivos, krs, pessoas, marcos, diasParada, hoje: hojeStr }),
    [iniciativas, objetivos, krs, pessoas, marcos, diasParada, hojeStr],
  );
  const krsDe = useMemo(() => {
    const ritmos = ritmosDoPlano(objetivos, krs, medicoes, hojeStr);
    const m = new Map<string, KrDaFaixa[]>();
    for (const kr of krs) {
      const ritmo = ritmos.get(kr.id);
      if (kr.objetivo_id && ritmo) m.set(kr.objetivo_id, [...(m.get(kr.objetivo_id) ?? []), { kr, ritmo }]);
    }
    return m;
  }, [objetivos, krs, medicoes, hojeStr]);

  const trimestre = trimestreDe(hojeStr);
  // "Minhas" casa o nome do cabeçalho com uma pessoa pela mesma chave que a
  // mesclagem de fichas usa — sem acento e sem caixa.
  const autorChave = chaveDoNome(lerAutor());
  const minhaPessoa = autorChave ? pessoas.find(p => chaveDoNome(p.nome) === autorChave)?.id ?? null : null;
  const ativosAvancados = (objetivoFiltro ? 1 : 0) + (donoFiltro ? 1 : 0) + (situacao !== 'todas' ? 1 : 0);

  /** A mesma regra serve ao filtro e à contagem do chip: duas cópias divergiriam. */
  const naVisao = useCallback((l: LinhaIniciativa, chave: Exclude<Visao, ''>) => {
    if (chave === 'minhas') return l.iniciativa.dono_id === minhaPessoa;
    if (chave === 'fim_vencido') return l.atraso > 0;
    if (chave === 'paradas') return diasParada.has(l.iniciativa.id);
    if (chave === 'sem_kr') return idsSemKr.has(l.iniciativa.id);
    return !!l.fim && l.fim >= trimestre.ini && l.fim <= trimestre.fim;
  }, [minhaPessoa, diasParada, idsSemKr, trimestre.ini, trimestre.fim]);
  const contagemVisoes = useMemo(
    () => Object.fromEntries(VISOES.map(v => [v.chave, linhas.filter(l => naVisao(l, v.chave)).length])) as Record<Exclude<Visao, ''>, number>,
    [linhas, naVisao],
  );

  const filtradas = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return linhas.filter(l => {
      const i = l.iniciativa;
      if (idsDoRecorte && !idsDoRecorte.has(i.id)) return false;
      if (visao && !naVisao(l, visao)) return false;
      if (situacao === 'ativas' && !iniciativaAtiva(i)) return false;
      if (situacao === 'atencao' && !atencao.has(i.id)) return false;
      if (situacao !== 'todas' && situacao !== 'ativas' && situacao !== 'atencao' && i.status !== situacao) return false;
      if (objetivoFiltro && i.objetivo_id !== objetivoFiltro) return false;
      if (donoFiltro === 'sem' ? !!i.dono_id : donoFiltro && i.dono_id !== donoFiltro) return false;
      return !q || [i.nome, i.descricao, i.recurso, l.objetivo, l.dono].join(' ').toLowerCase().includes(q);
    });
  }, [linhas, idsDoRecorte, busca, situacao, objetivoFiltro, donoFiltro, atencao, visao, naVisao]);

  const grupos = useMemo(
    () => agruparLinhas(filtradas.filter(l => l.aberta), agrupamento, ordem),
    [filtradas, agrupamento, ordem],
  );
  const encerradas = useMemo(() => ordenarLinhas(filtradas.filter(l => !l.aberta), ordem), [filtradas, ordem]);
  const soEncerradas = grupos.length === 0;
  // A Matriz responde "por onde começar", então lê só as abertas; quem quer ver
  // as concluídas nela escolhe pela Situação. O cabeçalho conta o portfólio todo.
  const filaAberta = useMemo(() => filaDePrioridade(linhas.filter(l => l.aberta)), [linhas]);
  const linhasDaMatriz = useMemo(() => (situacao === 'todas' ? filtradas.filter(l => l.aberta) : filtradas), [filtradas, situacao]);
  const filaNaTela = useMemo(() => filaDePrioridade(linhasDaMatriz), [linhasDaMatriz]);

  const vencidas = useMemo(() => linhas.filter(l => l.atraso > 0).map(l => l.iniciativa), [linhas]);
  const sugestao = useMemo(
    () => comecePorAqui({ iniciativas, vencidas, marcos, atrasadas: saude.atrasadas, semMarco: saude.semMarco, hoje: hojeStr }),
    [iniciativas, vencidas, marcos, saude, hojeStr],
  );

  const atual = selecionada ? iniciativas.find(i => i.id === selecionada) ?? null : null;

  // O lote da barra é o que a LISTA mostra e venceu. Sem filtro ele é o mesmo da
  // faixa do topo, e o botão fica só lá: uma ação, um lugar. Com um recorte a
  // faixa cede ao aviso dele, e o botão volta.
  const doLote = useMemo(() => filtradas.filter(l => l.atraso > 0).map(l => l.iniciativa), [filtradas]);
  const loteNaFaixa = !avisoDoRecorte && doLote.length === vencidas.length;

  function comeceAqui(): ReactNode {
    if (naMatriz) {
      const primeira = filaAberta[0];
      return primeira && (
        <Insight acao={{ rotulo: 'Abrir iniciativa', onClick: () => abrir(primeira.linha.iniciativa.id) }}>
          priorize <b>{nomeDoItem(primeira)}</b>: nota <b>{formatarNota(primeira.nota)}</b>, a maior da fila.
        </Insight>
      );
    }
    if (!sugestao) return null;
    const nome = (i: Iniciativa) => <b>{i.nome || 'iniciativa sem nome'}</b>;
    if (sugestao.kind === 'fim_vencido') {
      const lista = sugestao.iniciativas;
      const dias = linhas.find(l => l.iniciativa === lista[0])?.atraso ?? 0;
      return (
        <Insight acao={{ rotulo: lista.length === 1 ? 'Replanejar' : `Replanejar as ${lista.length}`, onClick: () => setReplanejando(lista) }}>
          {lista.length === 1
            ? <>replaneje {nome(lista[0])}: o fim {dias === 1 ? 'venceu ontem' : `venceu há ${dias} dias`}.</>
            : <>replaneje as <b>{lista.length} iniciativas</b> com o fim vencido: um motivo só, com todas as datas na mesma grade.</>}
        </Insight>
      );
    }
    if (sugestao.kind === 'marco_vencido') {
      return (
        <Insight acao={{ rotulo: 'Abrir iniciativa', onClick: () => abrir(sugestao.iniciativa.id) }}>
          entregue ou replaneje o marco “{sugestao.marco.nome || 'sem nome'}”, de {nome(sugestao.iniciativa)}: venceu há
          {' '}<b>{plural(sugestao.dias, 'dia', 'dias')}</b>
          {sugestao.n > 1 ? `, o mais antigo entre ${sugestao.n} iniciativas com marco vencido.` : '.'}
        </Insight>
      );
    }
    if (sugestao.kind === 'sem_marco') {
      return (
        <Insight acao={{ rotulo: 'Abrir iniciativa', onClick: () => abrir(sugestao.iniciativa.id) }}>
          defina o primeiro marco de {nome(sugestao.iniciativa)}
          {sugestao.n > 1
            ? <>, a de maior prioridade entre <b>{sugestao.n} ativas sem marco</b>.</>
            : ': sem ele não há como verificar a entrega.'}
        </Insight>
      );
    }
    return (
      <Insight acao={{ rotulo: 'Definir data', onClick: () => setMarcoSemData(sugestao.marco) }}>
        dê uma data ao marco “{sugestao.marco.nome || 'sem nome'}”, de {nome(sugestao.iniciativa)}: sem data não há como medir atraso
        {sugestao.n > 1 ? <>, e são <b>{sugestao.n} marcos</b> assim.</> : '.'}
      </Insight>
    );
  }

  const qtdMarcos = (id: string) => marcos.filter(m => m.iniciativa_id === id).length;

  async function excluir(i: Iniciativa) {
    const presas = acoes_risco.filter(a => a.iniciativa_id === i.id).length;
    const nMarcos = qtdMarcos(i.id);
    const partes = ['Ela some do portfólio.'];
    partes.push(nMarcos > 0 ? `${plural(nMarcos, 'O marco vai', 'Os ' + nMarcos + ' marcos vão')} junto.` : 'Não tem marco cadastrado.');
    if (presas > 0) partes.push(`${plural(presas, 'A ação de risco vinculada volta', 'As ' + presas + ' ações de risco vinculadas voltam')} a ser mitigação autônoma — o risco continua tratado, mas sem sustentar objetivo.`);
    if (!(await confirmar({
      titulo: `Excluir "${i.nome || 'iniciativa sem nome'}"?`,
      consequencia: partes.join(' '),
      rotuloConfirmar: 'Excluir iniciativa',
    }))) return;
    const ok = await deleteEntidade('iniciativas', i.id);
    if (ok) { setEditando(null); onSelecionar(null); }
  }

  if (loading && iniciativas.length === 0) {
    return (
      <div className="tab-page-lg iniciativas-page">
        <div className="app-loading" role="status" aria-label="Carregando iniciativas…">
          <div className="skeleton-table">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-lg iniciativas-page">
      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="error-banner-dismiss" onClick={clearError} aria-label="Fechar aviso">×</button>
        </div>
      )}

      {!selecionada && (
        <CabecalhoAba
          aba="iniciativas"
          titulo={iniciativas.length === 0 ? 'Iniciativas' : naMatriz ? tituloDaMatriz(filaAberta) : atencao.size === 0 ? 'Nenhuma iniciativa pede atenção' : (
            <>
              <em>{plural(atencao.size, 'iniciativa', 'iniciativas')}</em>
              {' '}{atencao.size === 1 ? 'pede' : 'pedem'} atenção
              {diasParada.size > 0 && `, ${diasParada.size} ${diasParada.size === 1 ? 'está parada' : 'estão paradas'}`}
            </>
          )}
          subtitulo={naMatriz && iniciativas.length > 0
            ? subtituloDaMatriz(filaAberta.length, linhas.filter(l => l.aberta).length)
            : subtituloDaLista(iniciativas, marcos, hojeStr)}
          vistas={iniciativas.length > 0 ? {
            rotulo: 'Vista das iniciativas', valor: vista, opcoes: VISTAS,
            onMudar: v => { trocarVista(v); onMudarVista?.(v); },
          } : undefined}
          principal={{
            rotulo: '+ Nova iniciativa',
            onClick: () => setCriando(true),
            desabilitado: objetivos.length === 0,
            ajuda: objetivos.length === 0
              ? 'Cadastre um objetivo primeiro — iniciativa sem objetivo não é salva.'
              : undefined,
          }}
          faixa={comeceAqui()}
        />
      )}

      {selecionada && (
        <div className="ini-page-detail">
          <div className="ini-back-bar">
            <button className="btn btn-ghost" onClick={() => onSelecionar(null)}>← Voltar ao portfólio</button>
            <h1 ref={tituloRef} tabIndex={-1}>Detalhe da iniciativa</h1>
          </div>
          {atual ? <IniciativaDetalhe
            key={atual.id} iniciativa={atual}
            objetivo={atual.objetivo_id ? objetivoPorId.get(atual.objetivo_id) ?? null : null}
            pessoas={pessoas} marcos={marcos} acoes={acoes_risco} riscos={riscos} pf={pf}
            onEditar={() => setEditando(atual)} onAbrirRisco={onAbrirRisco}
          /> : <div className="card"><EmptyState message="Iniciativa não encontrada" hint="Ela pode ter sido removida. Volte ao portfólio para consultar as iniciativas disponíveis." /></div>}
        </div>
      )}

      {!selecionada && (iniciativas.length === 0 ? (
        <div className="card">
          <EmptyState
            message="Nenhuma iniciativa no portfólio"
            hint={objetivos.length === 0
              ? 'Cadastre um objetivo para vincular sua primeira iniciativa.'
              : 'Crie a primeira, ou extraia as que já existem dentro dos planos de ação pela Triagem.'}
            action={objetivos.length > 0
              ? { label: '+ Nova iniciativa', onClick: () => setCriando(true) }
              : undefined}
          />
        </div>
      ) : (
        <div className="ini-pagina">
          <div className="card ini-barra" data-filtros={filtrosAbertos || undefined} ref={medirBarra}>
            <div className="ini-barra-1">
              <div className="ini-visoes" role="group" aria-label="Visões salvas">
                <button className={`filter-pill${visao === '' ? ' active' : ''}`} aria-pressed={visao === ''} onClick={() => setVisao('')}>
                  Todas<b className="ini-visao-n tabular">{iniciativas.length}</b>
                </button>
                {VISOES.map(v => {
                  const semAutor = v.chave === 'minhas' && !minhaPessoa;
                  return (
                    <button
                      key={v.chave}
                      className={`filter-pill${visao === v.chave ? ' active' : ''}`}
                      aria-pressed={visao === v.chave}
                      disabled={semAutor}
                      title={semAutor ? 'Diga quem é você no cabeçalho para ver as suas.' : v.title}
                      onClick={() => setVisao(visao === v.chave ? '' : v.chave)}
                    >
                      {v.label}
                      {!semAutor && <b className="ini-visao-n tabular">{contagemVisoes[v.chave]}</b>}
                    </button>
                  );
                })}
              </div>
              <div className="ini-busca">
                <input ref={buscaRef} className="search-input" aria-label="Buscar iniciativas" placeholder="Buscar iniciativa  /" value={busca} onChange={e => setBusca(e.target.value)} />
                <button className="btn btn-ghost" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(!filtrosAbertos)}>
                  Filtros{ativosAvancados > 0 ? ` · ${ativosAvancados}` : ''} <span className="seta-menu" aria-hidden="true" />
                </button>
                {(ativosAvancados > 0 || busca) && <button className="btn btn-ghost" onClick={limparFiltros}>Limpar</button>}
              </div>
            </div>
            {!naMatriz && <div className="ini-barra-2">
              <span className="ini-conta" role="status">
                {filtradas.length === iniciativas.length ? plural(iniciativas.length, 'iniciativa', 'iniciativas') : `${filtradas.length} de ${iniciativas.length}`}
              </span>
              <span className="ini-legenda" aria-hidden="true">
                <span><MarcoQuadrado forma="entregue" />entregue</span>
                <span><MarcoQuadrado forma="em_curso" />em curso</span>
                <span><MarcoQuadrado forma="previsto" />a fazer</span>
                <span><MarcoQuadrado forma="atrasado" />vencido</span>
              </span>
              <span className="ini-controles">
                <label>Agrupar<select className="select-filter" value={agrupamento} onChange={e => setAgrupamento(e.target.value as AgrupamentoIni)}>{AGRUPAMENTOS.map(a => <option key={a.chave} value={a.chave}>{a.label}</option>)}</select></label>
                <label>Ordem<select className="select-filter" value={ordem} onChange={e => setOrdem(e.target.value as OrdemIni)}>{ORDENS.map(o => <option key={o.chave} value={o.chave}>{o.label}</option>)}</select></label>
              </span>
              {doLote.length > 0 && !loteNaFaixa && (
                <button className="btn btn-ghost" title="Novo fim e novas datas de marco, com um motivo só." onClick={() => setReplanejando(doLote)}>
                  Replanejar · {doLote.length}
                </button>
              )}
            </div>}
            {filtrosAbertos && (
              <div className="ini-filters">
                <label>Objetivo<select className="select-filter" value={objetivoFiltro} onChange={e => setObjetivoFiltro(e.target.value)}><option value="">Todos os objetivos</option>{objetivos.map(o => <option key={o.id} value={o.id}>{o.descricao === OBJETIVO_BALDE ? 'Sem objetivo vinculado' : o.descricao || 'Sem descrição'}</option>)}</select></label>
                <label>Responsável<select className="select-filter" value={donoFiltro} onChange={e => setDonoFiltro(e.target.value)}><option value="">Todos os responsáveis</option><option value="sem">Sem responsável</option>{pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
                <label>Situação<select className="select-filter" value={situacao} onChange={e => setSituacao(e.target.value)}><option value="todas">Todas as situações</option><option value="ativas">Ativas</option><option value="atencao">Precisam de atenção</option>{Object.entries(ROTULO_STATUS_INICIATIVA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              </div>
            )}
          </div>

          {filtradas.length === 0
            ? <div className="card"><EmptyState message="Nenhuma iniciativa com esses filtros" action={{ label: 'Limpar filtros', onClick: limparFiltros }} /></div>
            : naMatriz ? (
              <MatrizIniciativas
                fila={filaNaTela}
                semNota={linhasDaMatriz.filter(l => l.aberta && l.nota == null)}
                onAbrir={abrir}
                onAvaliar={setEditando}
              />
            ) : (
              <IniciativasLista
                agrupamento={agrupamento}
                grupos={grupos}
                encerradas={encerradas}
                recolhidos={recolhidos}
                onAlternar={chave => setRecolhidos(recolhidos.includes(chave) ? recolhidos.filter(k => k !== chave) : [...recolhidos, chave])}
                encerradasAbertas={soEncerradas ? !soEncerradasFechadas : encerradasAbertas}
                onAlternarEncerradas={() => (soEncerradas ? setSoEncerradasFechadas(v => !v) : setEncerradasAbertas(v => !v))}
                krsDe={krsDe}
                resolverKr={visao === 'sem_kr' || recorte === RECORTE_SEM_KR}
                hoje={hojeStr}
                onAbrir={abrir}
                onEditar={setEditando}
                onEscolherKr={setEscolhendoKr}
                onDefinirData={setMarcoSemData}
                onIrAoPlano={() => onIrPara('objetivos')}
              />
            )}

          {!naMatriz && (
            <FaltamDados
              linha
              itens={faltamDadosDasIniciativas({ iniciativas, marcos }).map(f => ({ rotulo: f.rotulo, feitos: f.feitos, total: f.total }))}
            />
          )}
        </div>
      ))}

      {dialogoConfirmacao}

      {marcoSemData && (
        <MarcoModal
          key={marcoSemData.id}
          marco={marcoSemData}
          iniciativaId={marcoSemData.iniciativa_id ?? ''}
          iniciativaNome={iniciativas.find(i => i.id === marcoSemData.iniciativa_id)?.nome || 'Iniciativa sem nome'}
          erro={error}
          onSalvar={dados => patchEntidade('marcos', marcoSemData.id, dados, marcoSemData.version)}
          onClose={() => setMarcoSemData(null)}
        />
      )}

      {replanejando && (
        <ReplanejarModal
          iniciativas={replanejando}
          marcos={marcos}
          hoje={hojeStr}
          erro={error}
          onReplanejar={replanejar}
          onClose={() => setReplanejando(null)}
        />
      )}

      {escolhendoKr && (
        <VinculoKrModal
          alvo={{ tipo: 'iniciativa', iniciativa: escolhendoKr }}
          objetivos={objetivos}
          krs={krs}
          iniciativas={iniciativas}
          erro={error}
          onVincular={(ini, kr) => patchEntidade('iniciativas', ini.id, { kr_id: kr.id, objetivo_id: kr.objetivo_id }, ini.version)}
          onClose={() => setEscolhendoKr(null)}
        />
      )}

      {(criando || novoObjetivoId) && (
        <IniciativaModal
          objetivos={objetivos}
          krs={krs}
          pessoas={pessoas}
          qtdMarcos={0}
          objetivoInicial={novoObjetivoId} erro={error}
          onSalvar={dados => createEntidade('iniciativas', dados)}
          onClose={() => { setCriando(false); onNovaIniciativaFechada?.(); }}
        />
      )}

      {editando && (
        <IniciativaModal
          key={editando.id}
          iniciativa={editando}
          objetivos={objetivos}
          krs={krs}
          pessoas={pessoas}
          qtdMarcos={qtdMarcos(editando.id)}
          erro={error} onSalvar={dados => patchEntidade('iniciativas', editando.id, dados, editando.version)}
          onExcluir={() => { void excluir(editando); }}
          onClose={() => setEditando(null)}
        />
      )}
    </div>
  );
}
