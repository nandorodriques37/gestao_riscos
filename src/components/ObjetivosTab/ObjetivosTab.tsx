import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Iniciativa, Kr, Objetivo, StoredRiskRecord, Tab } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { useEstavel } from '../../hooks/useEstavel';
import { useSessionState } from '../../hooks/useSessionState';
import {
  CRITERIOS_OBJETIVOS, aplicarOrdemVisivel, moverPara, moverUm, ordenarObjetivos,
  type CriterioObjetivos,
} from '../../lib/ordemObjetivos';
import { formatarData, formatarMoeda, formatarPct, plural } from '../../lib/portfolioLabels';
import {
  contarConfianca, iniciativaAberta, iniciativasSemKr, revisaoDoPlano, ritmosDoPlano, type PinoRevisao,
} from '../../lib/planoKr';
import { contarPinos, tituloDaRevisao, tituloDoPlano } from '../../lib/planoUi';
import { ameacasSomadas } from '../../lib/portfolioMetrics';
import { RECORTE_SEM_KR } from '../../lib/recortes';
import { CabecalhoAba } from '../common/CabecalhoAba';
import { EmptyState } from '../common/EmptyState';
import { FaltamDados } from '../common/FaltamDados';
import { Insight } from '../common/Insight';
import { RecorteContext } from '../common/recorte';
import { Composicao, type Fatia } from '../common/Composicao';
import { useConfirmacao } from '../common/Confirmacao';
import { ObjetivoModal } from './ObjetivoModal';
import { MedicaoModal } from './MedicaoModal';
import { ListaObjetivos } from './ListaObjetivos';
import { ObjetivoDetalhe } from './ObjetivoDetalhe';
import { KrModal } from './KrModal';
import { VinculoKrModal, type AlvoVinculo } from './VinculoKrModal';
import { RevisaoPlano } from './RevisaoPlano';
import { ResumoPlano, type NumeroDoPlano } from './ResumoPlano';
import type { AcoesKr } from './KrsDoObjetivo';
import {
  ehBalde, montarLinhas, numeroIndicador, pedidoDeHoje, somarTotais, valorDoKr, type LinhaObjetivo,
} from './objetivosUi';

interface ObjetivosTabProps {
  idsDoRecorte?: Set<string> | null;
  /** O objetivo que um link pediu (a linha aberta de um risco, por exemplo). */
  objetivoPedido?: string | null;
  onCriarIniciativa: (objetivoId: string) => void;
  /** Para o bloco "riscos que ameaçam este objetivo", derivado das iniciativas. */
  riscos: StoredRiskRecord[];
  pf: UsePortfolio;
  onIrPara: (tab: Tab, recorte?: string) => void;
  onAbrirIniciativa: (id: string) => void;
  onAbrirRisco: (id: string) => void;
}

type EstadoOrdem = 'ocioso' | 'salvando' | 'salvo';
type VistaPlano = 'arvore' | 'revisao';

const CRITERIOS_VALIDOS = new Set<string>(CRITERIOS_OBJETIVOS.map(c => c.id));

/**
 * A aba Plano (antes Objetivos): objetivo → KR → iniciativa.
 *
 * Duas vistas sobre os mesmos dados, trocadas no cabeçalho. A Árvore é a lista
 * de objetivos, em que cada um abre nos seus KRs, com o ritmo de cada KR e quem
 * o move; a faixa de confiança e o título contam os KRs pela mesma regra. A
 * Revisão é só a pauta: os pinos de `revisaoDoPlano`, por tipo, com o verbo de
 * quem resolve — os números da Árvore não voltam ali.
 *
 * A Árvore é uma faixa com o plano inteiro e uma linha por objetivo: o KR 1,
 * onde ele está, a confiança e o que ainda ameaça; o detalhe prova cada um.
 * Tudo nasce recolhido: com seis objetivos abertos a tela era uma pilha de
 * cartões e ninguém comparava nada. O que não tem dado não ocupa lugar: impacto
 * e tendência voltam com o primeiro valor, e o que falta fica no pé da lista.
 *
 * A ordem da lista É a ordem manual, gravada para todos (`position` no
 * servidor). Impacto, progresso e prazo são VISTAS: reordenam na tela e não
 * gravam — voltar para Manual devolve a ordem combinada intacta.
 */
export function ObjetivosTab({
  riscos, pf, onIrPara, onAbrirIniciativa, onAbrirRisco, idsDoRecorte, objetivoPedido, onCriarIniciativa,
}: ObjetivosTabProps) {
  const {
    portfolio, loading, error, clearError, createEntidade, patchEntidade, deleteEntidade, reordenarObjetivos,
  } = pf;
  const { objetivos, medicoes, iniciativas, acoes_risco, pessoas, krs } = portfolio;
  const [editando, setEditando] = useState<Objetivo | null>(null);
  const [medindo, setMedindo] = useState<{ objetivo: Objetivo; kr: Kr } | null>(null);
  const [krEditando, setKrEditando] = useState<{ objetivo: Objetivo; kr?: Kr } | null>(null);
  const [vinculando, setVinculando] = useState<AlvoVinculo | null>(null);
  const [vistaSalva, setVista] = useSessionState<VistaPlano>('plano.vista', 'arvore');
  const vista: VistaPlano = vistaSalva === 'revisao' ? 'revisao' : 'arvore';
  const [criando, setCriando] = useState(false);
  const [mostrarEncerrados, setMostrarEncerrados] = useState(false);
  const [confirmar, dialogoConfirmacao] = useConfirmacao();
  const recorte = useContext(RecorteContext);

  const [criterioSalvo, setCriterio] = useSessionState<CriterioObjetivos>('objetivos.criterio', 'manual');
  const criterio: CriterioObjetivos = CRITERIOS_VALIDOS.has(criterioSalvo) ? criterioSalvo : 'manual';
  const [abertosSalvos, setAbertos] = useSessionState<string[]>('objetivos.abertos', []);
  const abertos = useMemo(() => new Set(Array.isArray(abertosSalvos) ? abertosSalvos : []), [abertosSalvos]);
  const [modoReordenar, setModoReordenar] = useState(false);
  const reordenando = modoReordenar && criterio === 'manual';

  /*
   * Ordem que está indo para o servidor. A tela já mostra a nova ordem
   * enquanto grava — esperar o ida e volta para a linha sair do lugar faria o
   * arraste parecer quebrado. Ao terminar volta a valer a lista do servidor:
   * em sucesso ela já é a nova ordem; em falha, é a de antes.
   */
  const [ordemPendente, setOrdemPendente] = useState<string[] | null>(null);
  const [estadoOrdem, setEstadoOrdem] = useState<EstadoOrdem>('ocioso');
  const [anuncio, setAnuncio] = useState('');
  /*
   * Uma gravação da ordem por vez. Cada POST abre a própria conexão no
   * servidor e disputa o lock da tabela: dois em voo fazem commit em qualquer
   * ordem, e vale o último a chegar — que pode ser uma ordem intermediária.
   * Enquanto uma está em voo, só a ordem MAIS RECENTE fica guardada e sai
   * quando ela terminar; as do meio já foram superadas e nem viajam.
   */
  const emVoo = useRef(false);
  const proximaOrdem = useRef<string[] | null>(null);

  // Chegar com um recorte do Painel abre os objetivos recortados: quem veio
  // resolver uma lacuna não deveria ter de achar e abrir cada um. Cada id abre
  // UMA vez por chegada: o recorte encolhe quando uma lacuna é resolvida, e
  // somar de novo os que sobraram reabriria o que a pessoa já fechou.
  const chaveRecorte = idsDoRecorte ? [...idsDoRecorte].sort().join('|') : '';
  const abertosPeloRecorte = useRef(new Set<string>());
  useEffect(() => {
    if (!chaveRecorte) {
      abertosPeloRecorte.current.clear();
      return;
    }
    const ids = chaveRecorte.split('|').filter(id => !abertosPeloRecorte.current.has(id));
    if (ids.length === 0) return;
    // O recorte só existe na Árvore: a pauta da Revisão não é filtrada.
    if (abertosPeloRecorte.current.size === 0) setVista('arvore');
    for (const id of ids) abertosPeloRecorte.current.add(id);
    setAbertos(prev => {
      const novos = ids.filter(id => !prev.includes(id));
      return novos.length > 0 ? [...prev, ...novos] : prev;
    });
  }, [chaveRecorte, setAbertos, setVista]);

  const linhas = useMemo(
    () => montarLinhas({ objetivos, iniciativas, medicoes, krs, acoes: acoes_risco, riscos, pessoas }),
    [objetivos, iniciativas, medicoes, krs, acoes_risco, riscos, pessoas],
  );
  const ritmos = useMemo(() => ritmosDoPlano(objetivos, krs, medicoes), [objetivos, krs, medicoes]);
  const confianca = useMemo(() => contarConfianca(ritmos.values()), [ritmos]);
  const pinos = useMemo(
    () => revisaoDoPlano({ objetivos, krs, medicoes, iniciativas }),
    [objetivos, krs, medicoes, iniciativas],
  );

  /** A ordem manual em vigor: a do servidor, ou a que está indo para lá. */
  const ordemManual = useMemo(() => {
    if (!ordemPendente) return objetivos;
    const porId = new Map(objetivos.map(o => [o.id, o]));
    const naOrdem = new Set(ordemPendente);
    return [
      ...ordemPendente.flatMap(id => porId.get(id) ?? []),
      // Criado por outra pessoa no meio da gravação: vai para o fim, como no servidor.
      ...objetivos.filter(o => !naOrdem.has(o.id)),
    ];
  }, [objetivos, ordemPendente]);

  const visiveis = useMemo(() => ordemManual.filter(o => (idsDoRecorte
    ? idsDoRecorte.has(o.id)
    : mostrarEncerrados || o.status !== 'abandonado')), [ordemManual, idsDoRecorte, mostrarEncerrados]);

  const linhaDe = (o: Objetivo): LinhaObjetivo[] => {
    const l = linhas.get(o.id);
    return l ? [l] : [];
  };

  const naVista = useMemo(() => ordenarObjetivos(
    visiveis.filter(o => !ehBalde(o)),
    criterio,
    o => {
      const l = linhas.get(o.id);
      return { impacto: l ? l.impacto.entregue + l.impacto.emJogo : 0, progresso: l?.progresso.pct ?? null };
    },
  ).flatMap(o => linhas.get(o.id) ?? []), [visiveis, criterio, linhas]);
  // O balde da migração vai para o fim em qualquer vista: é caixa de entrada,
  // não direção, e não entra na ordem.
  const baldes = visiveis.filter(ehBalde).flatMap(linhaDe);
  const todasVisiveis = [...naVista, ...baldes];
  const totais = somarTotais(todasVisiveis, medicoes, krs);

  const encerrados = objetivos.filter(o => o.status === 'abandonado').length;
  const ativosNoPortfolio = objetivos.filter(o => o.status === 'ativo' && !ehBalde(o)).length;
  const atingidos = objetivos.filter(o => o.status === 'atingido').length;

  /* ---------------- Abrir e fechar ---------------- */

  function alternar(id: string) {
    setAbertos(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }

  /**
   * Abre e leva até a linha — é o que a legenda da composição faz. O título
   * para abaixo do header fixo por `scroll-margin-top` (portfolio.css); sem
   * isso o foco caía num botão encoberto.
   */
  function abrirEIr(id: string) {
    setModoReordenar(false);
    setAbertos(prev => (prev.includes(id) ? prev : [...prev, id]));
    const suave = typeof matchMedia !== 'function'
      || !matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => {
      const el = document.getElementById(`objetivo-${id}`);
      el?.scrollIntoView?.({ block: 'start', behavior: suave ? 'smooth' : 'auto' });
      el?.focus({ preventScroll: true });
    });
  }

  // Link para UM objetivo: a linha dele aberta, estivesse a tela na Revisão ou com
  // ele escondido. Uma vez por chegada (a lista é relida a cada 15 s, e reabrir
  // desfaria o que a pessoa fechou), e só depois que ele vem do servidor.
  const pedidoAtendido = useRef<string | null>(null);
  const pedido = objetivos.find(o => o.id === objetivoPedido);
  const atender = useEstavel((o: Objetivo) => {
    if (pedidoAtendido.current === o.id) return;
    pedidoAtendido.current = o.id;
    setVista('arvore');
    if (o.status === 'abandonado') setMostrarEncerrados(true);
    abrirEIr(o.id);
  });
  useEffect(() => { if (pedido) atender(pedido); }, [pedido, atender]);

  const idsVisiveis = todasVisiveis.map(l => l.objetivo.id);
  const tudoAberto = idsVisiveis.length > 0 && idsVisiveis.every(id => abertos.has(id));
  function alternarTudo() {
    setAbertos(prev => (tudoAberto
      ? prev.filter(id => !idsVisiveis.includes(id))
      : [...new Set([...prev, ...idsVisiveis])]));
  }

  /** Ir para a Revisão solta o recorte: a pauta é inteira, e o aviso mentiria. */
  function trocarVista(v: VistaPlano) {
    if (v === 'revisao') recorte?.limpar();
    setVista(v);
  }

  /* ---------------- Ordem ---------------- */

  function trocarCriterio(c: CriterioObjetivos) {
    setCriterio(c);
    setEstadoOrdem('ocioso');
    if (c !== 'manual') setModoReordenar(false);
  }

  async function gravarOrdem(novaVisivel: string[], movidoId: string) {
    if (criterio !== 'manual') return;
    const todos = ordemManual.map(o => o.id);
    // A tela reordena só o que mostra; o servidor grava a lista inteira. Os
    // ocultos (abandonados, fora do recorte, o balde) ficam onde estavam.
    const completa = aplicarOrdemVisivel(todos, novaVisivel);
    if (completa.every((id, i) => id === todos[i])) return;

    const nome = linhas.get(movidoId)?.nome ?? 'Objetivo';
    setAnuncio(`${nome} na posição ${novaVisivel.indexOf(movidoId) + 1} de ${novaVisivel.length}`);
    setOrdemPendente(completa);
    setEstadoOrdem('salvando');
    proximaOrdem.current = completa;
    // Já há uma em voo: ela leva esta quando terminar.
    if (emVoo.current) return;

    emVoo.current = true;
    let ok = true;
    try {
      while (ok && proximaOrdem.current) {
        const ordem = proximaOrdem.current;
        proximaOrdem.current = null;
        ok = await reordenarObjetivos(ordem);
      }
    } finally {
      emVoo.current = false;
      // Em falha a fila cai inteira: as ordens seguintes foram montadas sobre
      // a que o servidor recusou, e a tela volta à que ele tem.
      proximaOrdem.current = null;
    }
    setOrdemPendente(null);
    setEstadoOrdem(ok ? 'salvo' : 'ocioso');
    if (!ok) setAnuncio('A ordem não foi salva. A lista voltou à ordem anterior.');
  }

  const idsNaVista = naVista.map(l => l.objetivo.id);
  const mover = (id: string, delta: -1 | 1) => { void gravarOrdem(moverUm(idsNaVista, id, delta), id); };
  const soltar = (id: string, alvoId: string) => { void gravarOrdem(moverPara(idsNaVista, id, alvoId), id); };

  const rotuloCriterio = CRITERIOS_OBJETIVOS.find(c => c.id === criterio)?.rotulo ?? '';
  // Em repouso não há o que dizer: a alça explica a si mesma no `title`.
  const textoEstado: string | null = estadoOrdem === 'salvando'
    ? 'Salvando a ordem…'
    : criterio !== 'manual'
      ? `Vista por ${rotuloCriterio.toLowerCase()}. A ordem manual continua guardada.`
      : estadoOrdem === 'salvo'
        ? 'Ordem salva · vale para todos'
        : reordenando ? 'Use ↑ ↓ em cada linha. A ordem vale para todos.' : null;

  /* ---------------- Ações do objetivo ---------------- */

  async function salvarNovo(dados: Record<string, unknown>) {
    return createEntidade('objetivos', dados);
  }

  /**
   * Declara o objetivo atingido. É decisão, não cálculo — igual ao "confirmar
   * mitigado" da Fila. A métrica só prova que a série cobriu o caminho até a
   * meta; quem responde pelo resultado é quem clica.
   */
  async function declararAtingido(o: Objetivo) {
    if (!(await confirmar({
      titulo: `Declarar "${o.descricao}" como atingido?`,
      consequencia: 'Todos os KRs já cobriram o caminho entre o ponto de partida e a meta. Ele sai da conta de '
        + 'objetivos ativos e passa a contar como alcançado — e quem declara responde por isso.',
      rotuloConfirmar: 'Declarar atingido',
      rotuloManter: 'Ainda não',
      perigo: false,
    }))) return;
    await patchEntidade('objetivos', o.id, { status: 'atingido' });
  }

  async function excluir(o: Objetivo) {
    const presas = iniciativas.filter(i => i.objetivo_id === o.id).length;
    if (presas > 0) {
      window.alert(
        `Este objetivo tem ${plural(presas, 'iniciativa pendurada', 'iniciativas penduradas')}. `
        + 'Mova-as para outro objetivo antes de excluir — iniciativa sem objetivo não é salva.',
      );
      return;
    }
    const nMedicoes = medicoes.filter(m => m.objetivo_id === o.id).length;
    const nKrs = krs.filter(k => k.objetivo_id === o.id).length;
    const vaoJunto = [
      nKrs > 0 ? plural(nKrs, 'KR', 'KRs') : null,
      nMedicoes > 0 ? plural(nMedicoes, 'leitura', 'leituras') : null,
    ].filter(Boolean);
    const verbo = vaoJunto.length === 1 && (nKrs === 1 || (nKrs === 0 && nMedicoes === 1)) ? 'vai' : 'vão';
    if (!(await confirmar({
      titulo: `Excluir o objetivo "${o.descricao}"?`,
      consequencia: vaoJunto.length > 0
        ? `Ele some do portfólio. ${vaoJunto.join(' e ')} ${verbo} junto — a tendência se perde.`
        : 'Ele some do portfólio. Não tem KR nem leitura registrada.',
      rotuloConfirmar: 'Excluir objetivo',
    }))) return;
    const ok = await deleteEntidade('objetivos', o.id);
    if (ok) setEditando(null);
  }

  const porId = (id: string) => objetivos.find(o => o.id === id) ?? null;

  /* ---------------- Ações do KR ---------------- */

  const krsDe = (objetivoId: string | null) => krs.filter(k => k.objetivo_id === objetivoId);
  /** "KR 2": a posição do KR dentro do objetivo, na ordem do servidor. */
  function rotuloDoKr(kr: Kr): string {
    return `KR ${krsDe(kr.objetivo_id).findIndex(k => k.id === kr.id) + 1}`;
  }

  async function salvarKr(dados: Record<string, unknown>): Promise<boolean> {
    if (!krEditando) return false;
    const { objetivo, kr } = krEditando;
    return kr
      ? patchEntidade('krs', kr.id, dados, kr.version)
      : createEntidade('krs', { ...dados, objetivo_id: objetivo.id });
  }

  /** Leituras do KR: as ligadas a ele e, se for o primeiro, as soltas do objetivo. */
  function leiturasDoKr(kr: Kr): number {
    const primeiro = krsDe(kr.objetivo_id)[0]?.id === kr.id;
    return medicoes.filter(m => m.kr_id === kr.id
      || (primeiro && !m.kr_id && m.objetivo_id === kr.objetivo_id)).length;
  }

  async function excluirKr(kr: Kr) {
    // Só as ligadas ao KR vão junto (cascade). As soltas do objetivo passam
    // a contar para o novo primeiro KR — não somem.
    const nLeituras = medicoes.filter(m => m.kr_id === kr.id).length;
    const soltas = leiturasDoKr(kr) - nLeituras;
    const nMovem = iniciativas.filter(i => i.kr_id === kr.id).length;
    const partes = [
      nLeituras > 0 ? (nLeituras === 1 ? 'A leitura registrada vai junto.' : `As ${nLeituras} leituras registradas vão junto.`) : null,
      nMovem > 0 ? `${plural(nMovem, 'iniciativa deixa', 'iniciativas deixam')} de mover um KR.` : null,
      soltas > 0 ? `${plural(soltas, 'leitura antiga sem KR passa', 'leituras antigas sem KR passam')} a contar para o próximo KR.` : null,
    ].filter(Boolean);
    if (!(await confirmar({
      titulo: `Excluir ${rotuloDoKr(kr)} "${kr.titulo}"?`,
      consequencia: partes.length > 0 ? partes.join(' ') : 'Não tem leitura nem iniciativa ligada.',
      rotuloConfirmar: 'Excluir KR',
    }))) return;
    const ok = await deleteEntidade('krs', kr.id);
    if (ok) {
      setKrEditando(null);
      // O cascade apagou leituras e soltou iniciativas no servidor: relê o pacote.
      await pf.refresh();
    }
  }

  async function vincular(i: Iniciativa, kr: Kr): Promise<boolean> {
    // O servidor recusa KR de outro objetivo: os dois campos viajam juntos.
    return patchEntidade('iniciativas', i.id, { kr_id: kr.id, objetivo_id: kr.objetivo_id }, i.version);
  }

  async function desvincular(i: Iniciativa, kr: Kr) {
    if (!(await confirmar({
      titulo: `Desvincular "${i.nome}" de ${rotuloDoKr(kr)}?`,
      consequencia: 'A iniciativa continua no mesmo objetivo, mas deixa de mover este KR — e entra na revisão como vínculo fraco.',
      rotuloConfirmar: 'Desvincular',
      rotuloManter: 'Manter',
      perigo: false,
    }))) return;
    await patchEntidade('iniciativas', i.id, { kr_id: null }, i.version);
  }

  function acoesKrDe(o: Objetivo): AcoesKr {
    return {
      onNovoKr: () => setKrEditando({ objetivo: o }),
      onEditarKr: kr => setKrEditando({ objetivo: o, kr }),
      onMedir: kr => setMedindo({ objetivo: o, kr }),
      onVincular: kr => setVinculando({ tipo: 'kr', kr, rotulo: rotuloDoKr(kr) }),
      onDesvincular: (i, kr) => { void desvincular(i, kr); },
      onAbrirIniciativa,
      onDeclarar: () => { void declararAtingido(o); },
    };
  }

  /** Da linha recolhida, o próximo passo do KR 1: definir, completar a régua ou medir. */
  function passoDoKr(id: string) {
    const l = linhas.get(id);
    if (!l) return;
    const primeiro = l.krs[0];
    if (!primeiro) setKrEditando({ objetivo: l.objetivo });
    else if (primeiro.ritmo.faltam.length > 0) setKrEditando({ objetivo: l.objetivo, kr: primeiro.kr });
    else setMedindo({ objetivo: l.objetivo, kr: primeiro.kr });
  }

  /* ---------------- Pinos da revisão ---------------- */

  function agirNoPino(p: PinoRevisao) {
    const o = p.objetivo_id ? porId(p.objetivo_id) : null;
    const kr = p.camada === 'kr' ? krs.find(k => k.id === p.id) : undefined;
    const ini = p.camada === 'iniciativa' ? iniciativas.find(i => i.id === p.id) : undefined;
    switch (p.motivo) {
      case 'sem_kr': if (o) setKrEditando({ objetivo: o }); return;
      case 'kr_incompleto': if (o && kr) setKrEditando({ objetivo: o, kr }); return;
      case 'kr_sem_iniciativa': if (kr) setVinculando({ tipo: 'kr', kr, rotulo: rotuloDoKr(kr) }); return;
      case 'objetivo_sem_iniciativa': if (o) onCriarIniciativa(o.id); return;
      case 'nao_move_kr':
      case 'kr_de_outro_objetivo': if (ini) setVinculando({ tipo: 'iniciativa', iniciativa: ini }); return;
      case 'sem_leitura':
      case 'leitura_vencida': if (o && kr) setMedindo({ objetivo: o, kr }); return;
      case 'fim_vencido':
      case 'fim_antes_do_inicio':
      case 'aprovada_sem_comecar': onAbrirIniciativa(p.id); return;
      case 'sem_dono': if (o) setEditando(o); return;
    }
  }

  function abrirPino(p: PinoRevisao) {
    if (p.camada === 'iniciativa') { onAbrirIniciativa(p.id); return; }
    if (!p.objetivo_id) return;
    setVista('arvore');
    abrirEIr(p.objetivo_id);
  }

  /* ---------------- Faixa do plano ---------------- */

  /*
   * A base é o plano, não a lista: com um recorte na tela, "6 objetivos" ao lado
   * da confiança dos 4 KRs continua sendo verdade.
   */
  const noPlano = [...linhas.values()].filter(l => l.objetivo.status !== 'abandonado');
  const semKr = noPlano.filter(l => !l.balde && l.objetivo.status === 'ativo' && l.krs.length === 0).length;
  const abertas = iniciativas.filter(iniciativaAberta).length;
  const semVinculo = iniciativasSemKr(iniciativas, krs).length;
  const riscosNoPlano = ameacasSomadas(noPlano.map(l => l.ameacas));
  const numeros: NumeroDoPlano[] = [
    {
      camada: 'objetivo', n: ativosNoPortfolio, rotulo: ativosNoPortfolio === 1 ? 'objetivo' : 'objetivos',
      ...(semKr > 0 ? { apoio: `${semKr} sem KR`, onAbrir: () => trocarVista('revisao') } : { apoio: 'todos com KR' }),
    },
    {
      camada: 'iniciativa', n: abertas, rotulo: abertas === 1 ? 'iniciativa aberta' : 'iniciativas abertas',
      ...(semVinculo > 0
        ? { apoio: `${semVinculo} não ${semVinculo === 1 ? 'move' : 'movem'} KR`, onAbrir: () => onIrPara('iniciativas', RECORTE_SEM_KR) }
        : { apoio: abertas > 0 ? 'todas movem um KR' : 'nenhuma em andamento' }),
    },
    {
      camada: 'risco', n: riscosNoPlano.total, rotulo: riscosNoPlano.total === 1 ? 'risco' : 'riscos',
      apoio: plural(riscosNoPlano.neutralizados, 'neutralizado', 'neutralizados'),
      title: 'Riscos que as iniciativas do plano tratam. Só conta como neutralizado o mitigado confirmado; tratamento entregue e ainda não fechado continua ameaçando.',
    },
  ];

  /* ---------------- Título e "Comece por aqui" ---------------- */

  const titulo = tituloDoPlano(confianca, ativosNoPortfolio);
  const naRevisao = vista === 'revisao' && todasVisiveis.length > 0;
  const tituloRevisao = tituloDaRevisao(pinos);

  /*
   * "Comece por aqui": o KR mais atrás do ritmo. Com a leitura vencida o ritmo
   * é um palpite sobre um número velho — primeiro se mede; com leitura em dia o
   * atraso é fato, e a pergunta passa a ser quem move o KR. Sem KR em risco, a
   * pauta da Revisão.
   */
  const krMaisAtras = [...naVista]
    .flatMap(l => l.krs.map(k => ({ l, k })))
    .filter(({ k }) => k.ritmo.confianca === 'risco')
    .sort((a, b) => (a.k.ritmo.pct ?? 0) - (a.k.ritmo.esperado ?? 0) - ((b.k.ritmo.pct ?? 0) - (b.k.ritmo.esperado ?? 0)))[0];
  const primeiroTipo = pinos[0]?.tipo;

  function comeceAqui(): ReactNode {
    if (krMaisAtras) {
      const { l, k } = krMaisAtras;
      const nome = <b>{k.kr.titulo}</b>;
      // A unidade vai uma vez só, na segunda cifra: nas duas, a frase não cabia numa linha.
      const atual = <b>{numeroIndicador(k.ritmo.atual)}</b>;
      const pedido = <b>{valorDoKr(pedidoDeHoje(k.kr, k.ritmo), k.kr.unidade)}</b>;
      return k.ritmo.leituraVencida ? (
        <Insight acao={{ rotulo: 'Registrar leitura', onClick: () => setMedindo({ objetivo: l.objetivo, kr: k.kr }) }}>
          meça {nome}: a última leitura é de {formatarData(k.ritmo.data).slice(0, 5)} e deu {atual}; o ritmo já pede {pedido}.
        </Insight>
      ) : (
        <Insight acao={{ rotulo: 'Abrir o objetivo', onClick: () => abrirEIr(l.objetivo.id) }}>
          reveja quem move {nome}: está em {atual} e o ritmo já pede {pedido}.
        </Insight>
      );
    }
    if (!primeiroTipo) return null;
    return (
      <Insight acao={{ rotulo: 'Abrir a revisão', onClick: () => trocarVista('revisao') }}>
        feche os pontos da revisão, a começar por
        {' '}<b>{contarPinos(primeiroTipo, pinos.filter(p => p.tipo === primeiroTipo).length)}</b>.
      </Insight>
    );
  }

  /* ---------------- Composição do impacto ---------------- */

  const comprometido = totais.entregue + totais.emJogo;
  const comIniciativa = totais.concluidas + totais.ativas;
  const semValor = totais.entreguesSemValor + totais.emCursoSemValor;
  // O entregue só vira número quando alguma concluída declarou valor. Sem
  // concluída ele não se aplica; com todas em branco, "R$ 0 · 0%" seria o
  // campo vazio posando de resultado.
  const entregueDeclarado = totais.concluidas > 0 && totais.entreguesSemValor < totais.concluidas;
  const fatiasImpacto: Fatia[] = [
    ...todasVisiveis
      .filter(l => l.impacto.entregue > 0)
      .sort((a, b) => b.impacto.entregue - a.impacto.entregue)
      .map(l => ({
        chave: l.objetivo.id,
        serie: 'concluida',
        label: l.balde ? 'A classificar · balde da migração' : l.nome,
        valor: l.impacto.entregue,
        rotulo: formatarMoeda(l.impacto.entregue),
        onClick: () => abrirEIr(l.objetivo.id),
      })),
    // Em jogo é um bloco só: dividir por objetivo o que ainda não foi entregue
    // poria promessa lado a lado com resultado, na mesma cor de régua.
    ...(totais.emJogo > 0
      ? [{
          chave: 'em_jogo', serie: 'em_jogo', label: 'Em jogo · iniciativas ativas',
          valor: totais.emJogo, rotulo: formatarMoeda(totais.emJogo),
        }]
      : []),
  ];

  /* ---------------- Render ---------------- */

  if (loading && objetivos.length === 0) {
    return (
      <div className="tab-page-lg">
        <div className="app-loading" role="status" aria-label="Carregando objetivos…">
          <div className="skeleton-table">
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton-row" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-lg">
      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="error-banner-dismiss" onClick={clearError} aria-label="Fechar aviso">×</button>
        </div>
      )}

      {dialogoConfirmacao}

      <CabecalhoAba
        aba="objetivos"
        titulo={naRevisao
          ? <>{tituloRevisao.antes}{tituloRevisao.alarme && <em>{tituloRevisao.alarme}</em>}{tituloRevisao.depois}</>
          : titulo ?? 'Plano'}
        subtitulo={naRevisao
          ? 'Regras fixas, recalculadas a cada mudança. Cada ponto leva a quem preenche.'
          : `${atingidos === 0 ? 'Nenhum objetivo atingido ainda' : plural(atingidos, 'objetivo atingido', 'objetivos atingidos')}. `
            + 'Cada linha diz se o número andou e o que ainda ameaça.'}
        vistas={todasVisiveis.length > 0 ? {
          rotulo: 'Vista do plano',
          valor: vista,
          opcoes: [{ id: 'arvore', rotulo: 'Árvore' }, { id: 'revisao', rotulo: 'Revisão', n: pinos.length }],
          onMudar: trocarVista,
        } : undefined}
        ocasionais={{
          acoes: encerrados > 0 && !naRevisao ? [{
            rotulo: mostrarEncerrados ? 'Ocultar abandonados' : `Mostrar abandonados · ${encerrados}`,
            onClick: () => setMostrarEncerrados(v => !v),
          }] : [],
        }}
        principal={{ rotulo: '+ Novo objetivo', onClick: () => setCriando(true) }}
        faixa={naRevisao ? undefined : comeceAqui()}
      />

      {!naRevisao && ativosNoPortfolio > 0 && <ResumoPlano confianca={confianca} numeros={numeros} />}

      {todasVisiveis.length === 0 ? (
        <div className="card">
          {objetivos.length === 0 ? (
            <EmptyState
              message="Nenhum objetivo cadastrado"
              hint="O objetivo é o porquê: o resultado de negócio que as iniciativas movem. Poucos e ativos — três a seis dão conta de um ano."
              action={{ label: '+ Novo objetivo', onClick: () => setCriando(true) }}
            />
          ) : (
            <EmptyState
              message="Nenhum objetivo à vista"
              hint={idsDoRecorte
                ? 'Nenhum objetivo sobrou neste recorte — a lacuna que o trouxe até aqui já foi resolvida.'
                : 'Os objetivos cadastrados estão todos abandonados. Mostre-os para consultar ou reativar.'}
              action={!idsDoRecorte && encerrados > 0
                ? { label: `Mostrar abandonados · ${encerrados}`, onClick: () => setMostrarEncerrados(true) }
                : undefined}
            />
          )}
        </div>
      ) : (
        <>
          {naRevisao ? (
            <RevisaoPlano
              pinos={pinos}
              objetivos={objetivos}
              krs={krs}
              iniciativas={iniciativas}
              rotuloDoKr={rotuloDoKr}
              onAgir={agirNoPino}
              onAbrir={abrirPino}
            />
          ) : (
          <>
          {comprometido > 0 && (
            <section className="card objetivos-impacto" aria-labelledby="objetivos-impacto-titulo">
              <div className="section-title" id="objetivos-impacto-titulo">De onde vem o impacto</div>
              {entregueDeclarado ? (
                <div className="bento-sub">
                  <span className="tabular">{formatarMoeda(totais.entregue)}</span> entregues de
                  {' '}<span className="tabular">{formatarMoeda(comprometido)}</span> comprometidos ·
                  {' '}<span className="tabular">{formatarPct(totais.entregue / comprometido)}</span> já virou resultado
                </div>
              ) : (
                <div className="bento-sub">
                  <span className="tabular">{formatarMoeda(totais.emJogo)}</span> em jogo ·
                  {' '}{totais.concluidas === 0
                    ? 'nenhuma iniciativa concluída ainda'
                    : `${plural(totais.concluidas, 'concluída', 'concluídas')} sem valor de impacto declarado`}
                </div>
              )}
              <Composicao fatias={fatiasImpacto} vazio="Nenhum valor de impacto declarado." />
              {semValor > 0 && (
                <div className="bento-lacuna">
                  <span aria-hidden="true">▲</span>
                  {plural(semValor, 'iniciativa sem valor de impacto', 'iniciativas sem valor de impacto')} — os totais são piso
                </div>
              )}
            </section>
          )}

          <div className="sr-only" aria-live="polite">{anuncio}</div>
          <ListaObjetivos
            linhas={naVista}
            baldes={baldes}
            abertos={abertos}
            onAlternar={alternar}
            onAbrir={id => setAbertos(prev => (prev.includes(id) ? prev : [...prev, id]))}
            podeReordenar={criterio === 'manual'}
            reordenando={reordenando}
            onMover={mover}
            onSoltar={soltar}
            totais={totais}
            estado={textoEstado}
            ferramentas={(
              <div className="objetivos-ferramentas">
                <label className="objetivos-ordem">
                  <span>Ordem</span>
                  <select
                    className="select-filter" value={criterio}
                    onChange={e => trocarCriterio(e.target.value as CriterioObjetivos)}
                  >
                    {CRITERIOS_OBJETIVOS.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
                  </select>
                </label>
                {/* No computador a alça já move; o modo é o caminho do celular (portfolio.css). */}
                <button
                  type="button"
                  className="btn btn-ghost objetivos-reordenar"
                  aria-pressed={reordenando}
                  disabled={criterio !== 'manual' || (naVista.length < 2 && !reordenando)}
                  onClick={() => setModoReordenar(v => !v)}
                >
                  {reordenando ? 'Pronto' : 'Reordenar'}
                </button>
                <button type="button" className="btn btn-ghost" onClick={alternarTudo} disabled={reordenando}>
                  {tudoAberto ? 'Recolher tudo' : 'Expandir tudo'}
                </button>
              </div>
            )}
            onPassoKr={passoDoKr}
            onDeclararValor={() => onIrPara('iniciativas')}
            detalhe={l => (
              <ObjetivoDetalhe
                id={`objetivo-detalhe-${l.objetivo.id}`}
                linha={l}
                onEditar={() => setEditando(l.objetivo)}
                acoesKr={acoesKrDe(l.objetivo)}
                onCriarIniciativa={() => onCriarIniciativa(l.objetivo.id)}
                onAbrirIniciativa={onAbrirIniciativa}
                onAbrirRisco={onAbrirRisco}
              />
            )}
          />

          <FaltamDados
            linha
            itens={[
              {
                rotulo: 'Valor de impacto das iniciativas',
                feitos: comIniciativa - semValor,
                total: comIniciativa,
                onAbrir: () => onIrPara('iniciativas'),
              },
              {
                rotulo: 'Objetivos com KR medido',
                feitos: totais.ativos - totais.semNumero,
                total: totais.ativos,
                onAbrir: () => trocarVista('revisao'),
              },
            ]}
          />
          </>
          )}
        </>
      )}

      {iniciativas.some(i => !i.objetivo_id) && (
        <div className="card">
          <div className="section-title">
            {plural(iniciativas.filter(i => !i.objetivo_id).length, 'iniciativa sem objetivo', 'iniciativas sem objetivo')}
          </div>
          <div className="bento-sub">
            Não deveriam existir — a regra recusa iniciativa sem objetivo na gravação.
            Provavelmente o objetivo delas foi excluído. Reatribua pelo detalhe de cada uma.
          </div>
          <div className="lista-linhas">
            {iniciativas.filter(i => !i.objetivo_id).map(i => (
              <div className="lista-linha" key={i.id}>
                <button
                  className="lista-texto link-ini objetivo-ini-nome"
                  onClick={() => onAbrirIniciativa(i.id)}
                >
                  {i.nome || 'Iniciativa sem nome'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {criando && (
        <ObjetivoModal
          pessoas={pessoas}
          erro={error} onSalvar={salvarNovo}
          onClose={() => setCriando(false)}
        />
      )}

      {medindo && (
        <MedicaoModal
          key={medindo.kr.id}
          objetivo={medindo.objetivo}
          kr={medindo.kr}
          krs={krs}
          rotulo={rotuloDoKr(medindo.kr)}
          medicoes={medicoes}
          pf={pf}
          onClose={() => setMedindo(null)}
        />
      )}

      {editando && (
        <ObjetivoModal
          key={editando.id}
          objetivo={editando}
          pessoas={pessoas}
          erro={error} onSalvar={dados => patchEntidade('objetivos', editando.id, dados, editando.version)}
          onExcluir={() => { void excluir(editando); }}
          onClose={() => setEditando(null)}
        />
      )}

      {krEditando && (
        <KrModal
          key={krEditando.kr?.id ?? `novo-${krEditando.objetivo.id}`}
          kr={krEditando.kr}
          objetivoNome={krEditando.objetivo.descricao}
          rotulo={krEditando.kr ? rotuloDoKr(krEditando.kr) : `KR ${krsDe(krEditando.objetivo.id).length + 1}`}
          erro={error}
          onSalvar={salvarKr}
          onExcluir={krEditando.kr ? () => { void excluirKr(krEditando.kr!); } : undefined}
          onClose={() => setKrEditando(null)}
        />
      )}

      {vinculando && (
        <VinculoKrModal
          alvo={vinculando}
          objetivos={objetivos}
          krs={krs}
          iniciativas={iniciativas}
          erro={error}
          onVincular={vincular}
          onClose={() => setVinculando(null)}
        />
      )}
    </div>
  );
}
