import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ModoRisco, RiskRecord, StoredRiskRecord, Tab } from './types';
import { MODOS_RISCO } from './types';
import { TopBar } from './components/TopBar/TopBar';
import { NavRail } from './components/NavRail/NavRail';
import { NavBottom } from './components/NavBottom/NavBottom';
import { pendenciasDoTrilho } from './lib/navPendencias';
const PainelTab = lazy(() => import('./components/PainelTab/PainelTab').then(m => ({ default: m.PainelTab })));
const ObjetivosTab = lazy(() => import('./components/ObjetivosTab/ObjetivosTab').then(m => ({ default: m.ObjetivosTab })));
const IniciativasTab = lazy(() => import('./components/IniciativasTab/IniciativasTab').then(m => ({ default: m.IniciativasTab })));
const FilaRiscos = lazy(() => import('./components/RegistroTab/FilaRiscos').then(m => ({ default: m.FilaRiscos })));
const RegistroTab = lazy(() => import('./components/RegistroTab/RegistroTab').then(m => ({ default: m.RegistroTab })));
const RastroTab = lazy(() => import('./components/RastroTab/RastroTab').then(m => ({ default: m.RastroTab })));
const GraficosTab = lazy(() => import('./components/GraficosTab/GraficosTab').then(m => ({ default: m.GraficosTab })));
const TarefasTab = lazy(() => import('./components/TarefasTab/TarefasTab').then(m => ({ default: m.TarefasTab })));
const PessoasTab = lazy(() => import('./components/PessoasTab/PessoasTab').then(m => ({ default: m.PessoasTab })));
const TriagemTab = lazy(() => import('./components/TriagemTab/TriagemTab').then(m => ({ default: m.TriagemTab })));
// O editor (TipTap) só desce com a aba: nenhuma outra tela paga por ele.
const AnotacoesTab = lazy(() => import('./components/AnotacoesTab/AnotacoesTab').then(m => ({ default: m.AnotacoesTab })));
import { EditModal } from './components/EditModal/EditModal';
import { CabecalhoAba, type Vista } from './components/common/CabecalhoAba';
import { PromoverAcaoModal } from './components/RegistroTab/PromoverAcaoModal';
import { PaletaComando, type AberturaPorTipo, type AtalhoPaleta, type ItemPaleta } from './components/common/PaletaComando';
import { useConfirmacao } from './components/common/Confirmacao';
import { NomeModal } from './components/common/NomeModal';
import { RecorteContext } from './components/common/recorte';
import { gruposCom } from './components/NavRail/secoes';
import { nomeRisco, plural } from './lib/portfolioLabels';
import { prontosParaFechar, cadeiaQuebrada } from './lib/portfolioMetrics';
import type { AbaRisco } from './components/RegistroTab/FilaRiscos';
import { contagemDaTriagem, triagemNoMenu } from './lib/triagem';
import { useAppNavigation } from './hooks/useAppNavigation';
import { modoAoAbrirRiscos, readRoute, recorteNaTela, type AppRoute } from './lib/navigation';
import { rotuloDoRecorte } from './lib/portfolioUi';
import { itensDoRecorte } from './lib/recortes';
import { AREAS, ROTINAS, CATEGORIAS, RECURSOS, RESPONSAVEIS } from './data/RiskData';
import { useRecords } from './hooks/useRecords';
import { useTasks } from './hooks/useTasks';
import { useNotas } from './hooks/useNotas';
import type { AlvoVinculo } from './lib/vinculoNota';
import { ordenarNotas, trechoDaNota } from './lib/notas';
import { usePortfolio } from './hooks/usePortfolio';
import { downloadRecordsCSV } from './lib/csv';
import {
  readRailExpandido, writeRailExpandido, trocarComTransicao, readEnumPref, writePref,
  applyThemePref, readThemePref, type ThemePref,
} from './lib/uiPrefs';
import { lerAutor, gravarAutor } from './lib/autor';
import { estadoDaSincronizacao } from './lib/sincronizacao';
import './App.css';

const POLL_INTERVAL = 15000;
const UNDO_TIMEOUT = 8000;
const MODO_RISCO_KEY = 'riskMatrix.modoRisco.v1';

/**
 * As quatro leituras do mesmo registro de risco. Não são destinos de menu:
 * "Rastro" e "Análise" no trilho sugeririam registros diferentes.
 */
const VISTAS_RISCO: readonly Vista<ModoRisco>[] = [
  { id: 'fila', rotulo: 'Fila', ajuda: 'A decisão: cada risco no seu estado, com a ação que falta.' },
  { id: 'tabela', rotulo: 'Tabela', ajuda: 'O cadastro: uma linha por risco, editável.' },
  { id: 'rastro', rotulo: 'Rastro', ajuda: 'O tratamento: o que foi feito e o que já pode ser fechado.' },
  { id: 'analise', rotulo: 'Análise', ajuda: 'A distribuição: heatmap, criticidade, área, rotina e recurso.' },
];

function App() {
  const { route, navigate, perguntar, emEspera } = useAppNavigation();
  const tab = route.tab;
  const editingId = route.risco;
  const iniciativaSel = route.iniciativa;
  const setEditingId = (id: string | null) => navigate({ ...route, risco: id });
  const setIniciativaSel = (id: string | null) => navigate({ ...route, iniciativa: id });
  const [railExpandido, setRailExpandido] = useState(readRailExpandido);
  // A leitura do registro de risco (`VISTAS_RISCO`), persistida como as outras
  // preferências de aba: quem trabalha no rastro ou na análise não quer voltar
  // para a tabela a cada recarga.
  const [modoRisco, setModoRisco] = useState<ModoRisco>(
    () => readEnumPref(MODO_RISCO_KEY, MODOS_RISCO, 'fila'),
  );
  // Recorte de risco só existe na Tabela. Quem chega com ele pelo endereço (um
  // link, o Voltar) cai na mesma leitura de quem chega pelo botão do Painel.
  // Vale na chegada: trocar para a Fila depois é escolha de quem usa, e abrir
  // um risco dali, com o mesmo recorte no endereço, não a desfaz.
  const recorteDeRiscos = tab === 'registro' ? route.recorte : null;
  const [recorteLido, setRecorteLido] = useState<string | null>(null);
  if (recorteDeRiscos !== recorteLido) {
    setRecorteLido(recorteDeRiscos);
    const leitura = modoAoAbrirRiscos(recorteDeRiscos);
    if (leitura) setModoRisco(leitura);
  }
  // Vive no App para o Painel e os Objetivos conseguirem abrir uma iniciativa.
  // Promoção de uma mitigação a iniciativa. Fica aqui, e não dentro do
  // EditModal, porque dois diálogos empilhados brigariam pelo foco.
  const [promovendoId, setPromovendoId] = useState<string | null>(null);
  // Aba em que o modal do risco abre quando quem pede é a fila (nota P × I → Resumo, + Ação → Tratamento).
  const [abaDoRisco, setAbaDoRisco] = useState<AbaRisco | undefined>(undefined);
  const [pendingUndo, setPendingUndo] = useState<Partial<RiskRecord> | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tema e identidade autodeclarada. Moravam dentro do `TopBar`; subiram porque
  // abaixo de 760px os dois aparecem TAMBÉM na folha "Mais" da barra inferior.
  // Um `useState` em cada componente daria duas verdades sobre o mesmo tema.
  const [theme, setTheme] = useState<ThemePref>(readThemePref);
  const [autor, setAutor] = useState(lerAutor);
  const [pedindoNome, setPedindoNome] = useState(false);
  const [paletaAberta, setPaletaAberta] = useState(false);
  // Diálogo de confirmação das exclusões de risco: consequência em números e
  // botões com nome, no lugar do window.confirm de "Tem certeza?".
  const [confirmar, dialogoConfirmacao] = useConfirmacao();

  useEffect(() => { applyThemePref(theme); }, [theme]);

  const pedirNome = useCallback(() => setPedindoNome(true), []);

  const {
    records, loading, error,
    hasPendingWrites, saveStatus, saveRecord, acceptRecord, addRecord, deleteRecordById, discardIfBlank,
    refresh, clearError,
  } = useRecords();

  // Fica no App porque decide se a aba Triagem aparece — e porque duas
  // instâncias do mesmo estado dariam duas verdades sobre a mesma fila.
  const pf = usePortfolio();
  const promovendo = pf.portfolio.acoes_risco.find(a => a.id === promovendoId) ?? null;

  // Mesmo argumento: o quadro era dono de `useTasks`, e por isso o Painel não
  // conseguia contar tarefa nenhuma — a aba Tarefas não está montada quando o
  // Painel está. Uma instância só, aqui, e as duas telas leem a mesma lista.
  const tarefas = useTasks();
  // As páginas da aba Anotações moram aqui pelo mesmo motivo e por mais um: o
  // salvamento automático pendente não pode morrer quando a aba desmonta.
  const notas = useNotas();
  const idsDoRecorte = useMemo(() => {
    if (!route.recorte) return null;
    return itensDoRecorte(route.recorte, {
      ...pf.portfolio, riscos: records, acoes: pf.portfolio.acoes_risco, trabalho: tarefas.tasks,
    });
  }, [route.recorte, records, pf.portfolio, tarefas.tasks]);
  // Selos do trilho: a MESMA conta das lacunas do Painel (laranja só em alarme).
  const pendencias = useMemo(() => pendenciasDoTrilho(
    cadeiaQuebrada({ ...pf.portfolio, riscos: records, acoes: pf.portfolio.acoes_risco, trabalho: tarefas.tasks }),
    pf.portfolio.objetivos.filter(o => o.status === 'ativo').length,
  ), [records, pf.portfolio, tarefas.tasks]);
  const { naFila: triagemPendente, promocoesPendentes: promocaoPendente } = contagemDaTriagem(pf.portfolio.acoes_risco);
  const migracaoIniciada = pf.portfolio.acoes_risco.length > 0;
  // Uma regra só, lida pelo rail, pela barra inferior (e a folha "Mais") e pela
  // paleta: a Triagem é aba de mudança, fica enquanto há trabalho e some
  // sozinha quando a migração acaba.
  const mostrarTriagem = triagemNoMenu({
    abaAtual: tab === 'triagem', migracaoIniciada, naFila: triagemPendente, promocoesPendentes: promocaoPendente,
  });

  // Espelha o estado do rail no <html> já na primeira pintura: o grid do shell
  // precisa saber a largura antes de o rail montar, senão o conteúdo salta.
  useEffect(() => { writeRailExpandido(railExpandido); }, [railExpandido]);

  useEffect(() => { writePref(MODO_RISCO_KEY, modoRisco); }, [modoRisco]);

  /**
   * Troca de seção com cross-fade onde o navegador suportar. Todas as trocas
   * que o app inicia perguntam aos guards por `perguntar` (e não pelo
   * `canNavigate` cru): a espera conta, e a correção automática da URL não
   * passa por cima dela (ver `useAppNavigation`).
   */
  const irPara = useCallback(async (destino: Tab, recorte?: string, modo?: ModoRisco) => {
    if (!(await perguntar())) return;
    const leitura = destino === 'registro' ? modoAoAbrirRiscos(recorte, modo) : null;
    if (leitura) setModoRisco(leitura);
    trocarComTransicao(() => navigate({ ...readRoute(''), tab: destino, recorte: recorte ?? null }));
  }, [navigate, perguntar]);
  /**
   * Troca de aba por um atalho (paleta, link para a iniciativa, criar
   * iniciativa a partir do objetivo). Passa pelos guards como `irPara`: a aba
   * que sai desmonta, e o guard que mora numa página — texto recusado na aba
   * Anotações, imagem subindo — não abre diálogo que impeça o atalho.
   */
  const navegarGuardado = useCallback(async (destino: AppRoute) => {
    if (!(await perguntar())) return false;
    return navigate(destino);
  }, [navigate, perguntar]);
  const abrirIniciativa = useCallback((id: string) => {
    void navegarGuardado({ ...readRoute(''), tab: 'iniciativas', iniciativa: id });
  }, [navegarGuardado]);
  /**
   * Abre uma página (ou volta à lista, com null). Passa pelos guards: trocar de
   * página desmonta o editor, e um envio de imagem em andamento pergunta antes.
   *
   * `substituir` é a escolha automática (a primeira página, a vizinha da que
   * saiu): com outra troca esperando os guards — um Voltar com diálogo aberto —
   * ela nem pergunta. Perguntar de novo abriria um segundo diálogo, que
   * responderia "ficar" pelo primeiro, e o destino pedido sumiria.
   */
  const selecionarNota = useCallback(async (id: string | null, opcoes?: { substituir?: boolean }) => {
    if (opcoes?.substituir && emEspera()) return false;
    // A metade de baixo fica onde está — menos quando a página pedida é ela
    // (a paleta abre qualquer página): a mesma página nas duas metades seriam
    // dois editores disputando o texto.
    const agora = readRoute(window.location.hash);
    const abaixo = agora.tab === 'anotacoes' && agora.notaAbaixo !== id ? agora.notaAbaixo : null;
    const destino: AppRoute = { ...readRoute(''), tab: 'anotacoes', nota: id, notaAbaixo: abaixo };
    if (!(await perguntar(destino))) return false;
    return navigate(destino, opcoes?.substituir);
  }, [navigate, perguntar, emEspera]);
  /** A página da metade de baixo (ou fecha a metade, com null). A de cima não sai do lugar. */
  const selecionarNotaAbaixo = useCallback(async (id: string | null, opcoes?: { substituir?: boolean }) => {
    if (opcoes?.substituir && emEspera()) return false;
    const agora = readRoute(window.location.hash);
    const destino: AppRoute = { ...readRoute(''), tab: 'anotacoes', nota: agora.nota, notaAbaixo: id === agora.nota ? null : id };
    if (!(await perguntar(destino))) return false;
    return navigate(destino, opcoes?.substituir);
  }, [navigate, perguntar, emEspera]);
  const abrirRisco = useCallback((id: string) => { setAbaDoRisco(undefined); return navigate({ ...route, risco: id }); }, [navigate, route]);
  const abrirRiscoNaAba = useCallback((id: string, aba?: AbaRisco) => { setAbaDoRisco(aba); return navigate({ ...route, risco: id }); }, [navigate, route]);

  // Ctrl/⌘+K abre a paleta — menos quando já há um diálogo aberto, que tem o
  // foco preso e ficaria brigando com ela pelo teclado.
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      if (!paletaAberta && document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setPaletaAberta(v => !v);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletaAberta]);

  // As páginas entram na paleta só com ela aberta: o trecho percorre o
  // documento, e a lista muda a cada salvamento automático de quem digita —
  // ninguém precisa reindexar páginas para uma paleta fechada. Fixadas e
  // recentes primeiro, como na aba: a paleta mostra só as seis primeiras.
  const paginasPaleta = useMemo<ItemPaleta[]>(() => (paletaAberta
    ? ordenarNotas(notas.notas).map(n => ({
      tipo: 'nota' as const, id: n.id, rotulo: n.titulo.trim() || 'Sem título',
      sub: trechoDaNota(n, 80) || undefined,
    }))
    : []), [paletaAberta, notas.notas]);

  /** O que a paleta indexa: os registros das camadas, com o mínimo para reconhecer. */
  const itensPaleta = useMemo<ItemPaleta[]>(() => {
    const objetivoPorId = new Map(pf.portfolio.objetivos.map(o => [o.id, o.descricao]));
    return [
      ...pf.portfolio.objetivos.map(o => ({ tipo: 'objetivo' as const, id: o.id, rotulo: o.descricao || 'Objetivo sem descrição' })),
      ...pf.portfolio.iniciativas.map(i => ({
        tipo: 'iniciativa' as const, id: i.id, rotulo: i.nome || 'Iniciativa sem nome',
        sub: i.objetivo_id ? objetivoPorId.get(i.objetivo_id) : undefined,
      })),
      ...records.filter(r => r.risco.trim()).map(r => ({ tipo: 'risco' as const, id: r.id, rotulo: nomeRisco(r), sub: r.area || undefined })),
      ...tarefas.tasks.map(t => ({ tipo: 'tarefa' as const, id: t.id, rotulo: t.tarefa || 'Tarefa sem título', sub: t.tipo || undefined })),
      ...pf.portfolio.pessoas.map(p => ({ tipo: 'pessoa' as const, id: p.id, rotulo: p.nome, sub: p.papel || undefined })),
      ...paginasPaleta,
    ];
  }, [pf.portfolio.objetivos, pf.portfolio.iniciativas, pf.portfolio.pessoas, records, tarefas.tasks, paginasPaleta]);

  // O que as Anotações enxergam do resto do app: tarefas (estado do chip),
  // pessoas ativas (dono), como criar tarefa, e os registros a que a página se liga.
  const addTask = tarefas.addTask;
  const contextoTarefasNota = useMemo(() => ({
    tarefas: tarefas.tasks,
    carregando: tarefas.loading,
    pessoas: pf.portfolio.pessoas.filter(p => p.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    criarTarefa: addTask,
  }), [tarefas.tasks, tarefas.loading, pf.portfolio.pessoas, addTask]);
  const alvosDeNota = useMemo<AlvoVinculo[]>(() => [
    ...itensPaleta.filter(i => i.tipo === 'objetivo' || i.tipo === 'iniciativa' || i.tipo === 'risco')
      .map(i => ({ tipo: i.tipo as AlvoVinculo['tipo'], id: i.id, rotulo: i.rotulo })),
  ], [itensPaleta]);

  /** Um destino por tipo: tipo sem destino não compila, e nenhum cai no de outro. */
  const abrirDaPaleta = useMemo<AberturaPorTipo>(() => ({
    objetivo: () => { void irPara('objetivos'); },
    iniciativa: abrirIniciativa,
    // O risco abre o modal sobre a aba atual: nada desmonta, nada a perguntar.
    risco: abrirRisco,
    tarefa: id => { void navegarGuardado({ ...readRoute(''), tab: 'tarefas', tarefa: id }); },
    pessoa: () => { void irPara('pessoas'); },
    nota: id => { void selecionarNota(id); },
  }), [irPara, abrirIniciativa, abrirRisco, navegarGuardado, selecionarNota]);

  /** Vistas que se procura pelo nome. A Priorização foi aba até virar a Matriz de Iniciativas. */
  const atalhosPaleta = useMemo<AtalhoPaleta[]>(() => [{
    chave: 'matriz', rotulo: 'Matriz de priorização', sub: 'Iniciativas',
    acao: () => { void navegarGuardado({ ...readRoute(''), tab: 'iniciativas', vista: 'matriz' }); },
  }], [navegarGuardado]);

  /** Excluir um risco desvincula as mitigações — não as apaga. O diálogo diz quantas. */
  function pedidoExcluirRisco(rec: StoredRiskRecord) {
    const mitigacoes = tarefas.tasks.filter(t => t.risco_id === rec.id).length;
    return {
      titulo: `Excluir o risco "${nomeRisco(rec)}"?`,
      consequencia: mitigacoes > 0
        ? `Ele some do registro. ${plural(mitigacoes, 'A mitigação vinculada fica', 'As ' + mitigacoes + ' mitigações vinculadas ficam')} sem risco — não são apagadas. Dá para desfazer por alguns segundos.`
        : 'Ele some do registro. Nenhuma mitigação depende dele. Dá para desfazer por alguns segundos.',
      rotuloConfirmar: 'Excluir risco',
    };
  }

  // Riscos com tratamento entregue esperando confirmação. Fica no App porque
  // alimenta o contador do Rastro, que aparece nos quatro modos.
  const prontos = useMemo(
    () => prontosParaFechar(records, pf.portfolio.acoes_risco, pf.portfolio.iniciativas),
    [records, pf.portfolio.acoes_risco, pf.portfolio.iniciativas],
  );

  // Fecha o snackbar de "desfazer" quando o componente desmonta.
  useEffect(() => () => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  }, []);

  function scheduleUndo(record: StoredRiskRecord) {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const { id: _id, ...data } = record;
    setPendingUndo(data);
    undoTimerRef.current = setTimeout(() => setPendingUndo(null), UNDO_TIMEOUT);
  }

  function handleUndoDelete() {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    if (pendingUndo) void addRecord(pendingUndo);
    setPendingUndo(null);
  }

  function dismissUndo() {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setPendingUndo(null);
  }

  // Mantém a matriz atualizada com o servidor (dados compartilhados pelo time),
  // sem atrapalhar quem está editando ou com gravações pendentes.
  //
  // As tarefas entram no mesmo relógio, mas SÓ fora da aba Tarefas: lá dentro
  // quem sincroniza é o próprio quadro, que sabe se há um arraste ou um modal
  // aberto. Dois relógios sobre a mesma lista embaralhariam os cards.
  const tarefasRefresh = tarefas.refresh;
  const tarefasPendentes = tarefas.hasPendingWrites;
  const foraDoQuadro = tab !== 'tarefas';
  const portfolioRefresh = pf.refresh;
  // As páginas ficam fora desse relógio: o texto é longo, e relê-lo a cada 15s
  // em todas as abas pesaria à toa. Relê ao entrar na aba e quando a janela
  // volta ao foco com a aba aberta — o próprio hook pula a leitura enquanto há
  // gravação pendente, então o texto de quem digita nunca é sobrescrito.
  const notasRefresh = notas.refresh;
  const naAnotacoes = tab === 'anotacoes';
  useEffect(() => {
    if (!naAnotacoes) return;
    void notasRefresh();
    const aoFocar = () => { if (!document.hidden) void notasRefresh(); };
    window.addEventListener('focus', aoFocar);
    return () => window.removeEventListener('focus', aoFocar);
  }, [naAnotacoes, notasRefresh]);

  useEffect(() => {
    const canSync = () => !document.hidden && !hasPendingWrites();
    const sync = () => {
      if (!canSync()) return;
      void refresh();
      void portfolioRefresh();
      if (foraDoQuadro && !tarefasPendentes()) void tarefasRefresh();
    };
    const interval = setInterval(sync, POLL_INTERVAL);
    window.addEventListener('focus', sync);
    return () => { clearInterval(interval); window.removeEventListener('focus', sync); };
  }, [hasPendingWrites, refresh, portfolioRefresh, foraDoQuadro, tarefasRefresh, tarefasPendentes]);

  function handleOpenEdit(idx: number) {
    const rec = records[idx];
    if (rec) setEditingId(rec.id);
  }

  async function handleDeleteRow(idx: number) {
    const rec = records[idx];
    if (!rec) return;
    if (!(await confirmar(pedidoExcluirRisco(rec)))) return;
    if (editingId === rec.id) setEditingId(null);
    const ok = await deleteRecordById(rec.id);
    if (ok) scheduleUndo(rec);
  }

  // A linha criada por "+ Novo risco" enquanto o formulário dela está aberto.
  // Fechou sem salvar nada, ela sai do registro. O efeito olha a rota, e não o
  // botão de fechar: Esc, clique fora, Voltar do navegador e troca de aba valem
  // igual. Quem confere se a linha está mesmo em branco é o servidor.
  const riscoRecemCriado = useRef<string | null>(null);
  useEffect(() => {
    const id = riscoRecemCriado.current;
    if (!id || editingId === id) return;
    riscoRecemCriado.current = null;
    void discardIfBlank(id);
  }, [editingId, discardIfBlank]);

  /** O segundo clique de um clique duplo criaria outra linha, que ninguém apagaria. */
  const criandoRisco = useRef(false);
  async function handleAddRow() {
    if (criandoRisco.current) return;
    criandoRisco.current = true;
    try {
      const created = await addRecord();
      riscoRecemCriado.current = created.id;
      setEditingId(created.id);
    } catch {
      // erro já sinalizado pelo hook (banner)
    } finally {
      criandoRisco.current = false;
    }
  }

  function handleCloseModal() {
    setAbaDoRisco(undefined);
    setEditingId(null);
  }

  // Grava o rascunho do modal imediatamente: estaciona o patch e força o flush
  // num único PATCH, reutilizando saveStatus/conflito/retry do hook.
  function handleCommitEdit(id: string, patch: Partial<RiskRecord>) {
    return saveRecord(id, patch);
  }

  async function handleDeleteFromModal() {
    if (!editingId) return;
    const id = editingId;
    const rec = records.find(r => r.id === id);
    if (!rec || !(await confirmar(pedidoExcluirRisco(rec)))) return;
    riscoRecemCriado.current = null;
    setEditingId(null);
    const ok = await deleteRecordById(id);
    if (ok && rec) scheduleUndo(rec);
  }

  const recorteVisivel = recorteNaTela(route, modoRisco);
  // Quem escreve o aviso é o cabeçalho da aba, no lugar da faixa "Comece por aqui".
  const recorteDaAba = recorteVisivel
    ? { texto: rotuloDoRecorte(recorteVisivel, idsDoRecorte?.size ?? 0), limpar: () => navigate({ ...route, recorte: null }, true) }
    : null;
  const editingRecord = editingId != null ? records.find(r => r.id === editingId) ?? null : null;
  const showLoading = loading && records.length === 0;
  // Abas que não leem o registro de risco: o aviso de erro e o esqueleto de
  // carregamento dele não são delas.
  const semRegistro = tab === 'tarefas' || tab === 'anotacoes';

  /**
   * O cabeçalho dos quatro modos de Riscos, um só: cada leitura manda o título
   * e o subtítulo que calcula (a Fila, também a faixa) e os controles ficam no
   * mesmo lugar ao trocar de modo.
   */
  function cabecalhoRisco(titulo: ReactNode, subtitulo: string, faixa?: ReactNode) {
    return (
      <CabecalhoAba
        aba="registro"
        titulo={titulo}
        subtitulo={subtitulo}
        vistas={{
          rotulo: 'Modo de leitura dos riscos',
          valor: modoRisco,
          opcoes: VISTAS_RISCO.map(v => (v.id === 'rastro' ? { ...v, n: prontos.length } : v)),
          onMudar: setModoRisco,
        }}
        ocasionais={{ acoes: [{ rotulo: '↓ CSV', ajuda: 'Exporta o registro inteiro de riscos', onClick: () => downloadRecordsCSV(records) }] }}
        principal={{ rotulo: '+ Novo risco', onClick: () => { void handleAddRow(); } }}
        faixa={faixa}
      />
    );
  }

  // Resumo do estado de gravação para o header. O detalhe por registro continua
  // no modal; aqui interessa só se o time está vendo dados sincronizados.
  const sync = estadoDaSincronizacao({
    comErro: Boolean(error || pf.error || tarefas.error),
    carregando: loading || tarefas.loading || pf.loading || pf.saving,
    gravacoes: [...Object.values(saveStatus), ...Object.values(tarefas.saveStatus)],
    pendente: hasPendingWrites() || tarefas.hasPendingWrites(),
  });

  return (
    <div className="app-shell" data-tab={tab}>
      <TopBar
        tab={tab}
        sync={sync}
        autor={autor}
        onPedirNome={pedirNome}
        theme={theme}
        onTheme={setTheme}
        onAbrirPaleta={() => setPaletaAberta(true)}
      />

      <NavRail
        tab={tab}
        onChangeTab={irPara}
        expandido={railExpandido}
        onToggle={() => setRailExpandido(v => !v)}
        mostrarTriagem={mostrarTriagem}
        triagemPendente={triagemPendente}
        pendencias={pendencias}
      />

      {/* As duas formas de navegação — o rail (expandido ou recolhido) e a
          barra inferior — ficam no DOM ao mesmo tempo; quem aparece em cada
          faixa é decidido em styles/rail.css, num lugar só. */}
      <NavBottom
        tab={tab}
        onChangeTab={irPara}
        mostrarTriagem={mostrarTriagem}
        triagemPendente={triagemPendente}
        pendencias={pendencias}
        autor={autor}
        onPedirNome={pedirNome}
        theme={theme}
        onTheme={setTheme}
      />

      <div className="app-conteudo">
      {!semRegistro && error && (
        <div className="error-banner">
          <span>{error}</span>
          <button onClick={() => { clearError(); void refresh(); }}>Tentar novamente</button>
          <button className="error-banner-dismiss" onClick={clearError}>×</button>
        </div>
      )}

      {!semRegistro && showLoading ? (
        <div className="app-loading" role="status" aria-label="Carregando matriz de risco…">
          <div className="skeleton-kpis">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-kpi" />)}
          </div>
          <div className="skeleton-table">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton-row" />)}
          </div>
        </div>
      ) : (
        <RecorteContext.Provider value={recorteDaAba}>
        <Suspense fallback={<div className="app-loading" role="status">Carregando seção…</div>}>
          {tab === 'painel' && (
            <PainelTab
              records={records}
              pf={pf}
              tarefas={tarefas.tasks}
              onIrPara={irPara}
            />
          )}

          {tab === 'objetivos' && (
            <ObjetivosTab idsDoRecorte={idsDoRecorte} onCriarIniciativa={objetivo => { void navegarGuardado({ ...readRoute(''), tab: 'iniciativas', objetivo }); }}
              riscos={records}
              pf={pf}
              onIrPara={irPara}
              onAbrirIniciativa={abrirIniciativa}
              onAbrirRisco={abrirRisco}
            />
          )}

          {tab === 'iniciativas' && (
            <IniciativasTab
              riscos={records}
              pf={pf}
              selecionada={iniciativaSel}
              onSelecionar={setIniciativaSel} idsDoRecorte={idsDoRecorte} recorte={route.recorte} novoObjetivoId={route.objetivo}
              onNovaIniciativaFechada={() => navigate({ ...route, objetivo: null }, true)}
              onAbrirRisco={abrirRisco}
              onIrPara={irPara}
              vistaPedida={route.vista}
              onMudarVista={vista => navigate({ ...route, vista: vista === 'matriz' ? vista : null }, true)}
            />
          )}

          {tab === 'registro' && modoRisco === 'fila' && (
            <FilaRiscos
              records={records}
              acoes={pf.portfolio.acoes_risco}
              iniciativas={pf.portfolio.iniciativas}
              pessoas={pf.portfolio.pessoas}
              saveStatus={saveStatus}
              onAtualizarRisco={saveRecord}
              onAbrirRisco={abrirRiscoNaAba}
              onVerRegistro={() => setModoRisco('tabela')}
              onAddRow={handleAddRow}
              cabecalho={cabecalhoRisco}
            />
          )}

          {tab === 'registro' && modoRisco === 'tabela' && (
            <RegistroTab idsDoRecorte={idsDoRecorte} recorte={route.recorte}
              records={records}
              acoes={pf.portfolio.acoes_risco}
              iniciativas={pf.portfolio.iniciativas}
              onOpenEdit={handleOpenEdit}
              onDeleteRow={handleDeleteRow}
              onAddRow={handleAddRow}
              areaOptions={AREAS}
              categoriaOptions={CATEGORIAS}
              cabecalho={cabecalhoRisco}
            />
          )}

          {tab === 'registro' && modoRisco === 'rastro' && (
            <RastroTab
              records={records}
              pf={pf}
              onAtualizarRisco={handleCommitEdit}
              onAbrirRisco={abrirRisco}
              onAbrirIniciativa={abrirIniciativa}
              onPromoverAcao={acao => setPromovendoId(acao.id)}
              onIrPara={irPara}
              cabecalho={cabecalhoRisco}
            />
          )}

          {tab === 'registro' && modoRisco === 'analise' && (
            <GraficosTab
              records={records}
              acoes={pf.portfolio.acoes_risco}
              iniciativas={pf.portfolio.iniciativas}
              cabecalho={cabecalhoRisco}
            />
          )}

          {tab === 'tarefas' && <TarefasTab records={records} pf={pf} tarefas={tarefas} idsDoRecorte={idsDoRecorte} autor={autor} selecionada={route.tarefa} onSelecionar={id => navigate({ ...route, tarefa: id })} onAbrirRisco={id => { void navegarGuardado({ ...readRoute(''), tab: 'registro', risco: id }); }} />}

          {tab === 'pessoas' && <PessoasTab pf={pf} onIrPara={irPara} />}

          {tab === 'triagem' && <TriagemTab records={records} pf={pf} />}

          {tab === 'anotacoes' && (
            <AnotacoesTab
              notas={notas}
              autor={autor}
              onPedirNome={pedirNome}
              selecionada={route.nota}
              onSelecionar={selecionarNota}
              abaixo={route.notaAbaixo}
              onSelecionarAbaixo={selecionarNotaAbaixo}
              tarefas={contextoTarefasNota}
              alvos={alvosDeNota}
            />
          )}
        </Suspense>
        </RecorteContext.Provider>
      )}
      </div>

      {editingRecord && !promovendoId && (
        <EditModal
          key={`${editingRecord.id}:${abaDoRisco ?? ''}`}
          record={editingRecord}
          abaInicial={abaDoRisco}
          saveStatus={saveStatus[editingRecord.id]}
          onCommit={async pedido => {
            const salvo = await pf.salvarRisco(pedido);
            // Salvou, é risco de verdade: fechar não descarta mais nada.
            if (salvo) { riscoRecemCriado.current = null; acceptRecord(salvo.record); }
            return salvo;
          }}
          error={pf.error} objetivos={pf.portfolio.objetivos}
          onClose={handleCloseModal}
          onDelete={handleDeleteFromModal}
          areaOptions={AREAS}
          rotinaOptions={ROTINAS}
          categoriaOptions={CATEGORIAS}
          recursoOptions={RECURSOS}
          responsavelOptions={RESPONSAVEIS}
          acoesVinculadas={pf.portfolio.acoes_risco.filter(a => a.risco_id === editingRecord.id)}
          pessoas={pf.portfolio.pessoas}
          iniciativas={pf.portfolio.iniciativas}
          onAbrirIniciativa={abrirIniciativa}
          onPromoverAcao={setPromovendoId}
        />
      )}

      {promovendo && (
        <PromoverAcaoModal
          acao={promovendo}
          risco={records.find(r => r.id === promovendo.risco_id) ?? null}
          objetivos={pf.portfolio.objetivos}
          pf={pf}
          onClose={() => setPromovendoId(null)}
          onPromovida={id => { setPromovendoId(null); abrirIniciativa(id); }}
        />
      )}

      <PaletaComando
        aberta={paletaAberta}
        onFechar={() => setPaletaAberta(false)}
        grupos={gruposCom(mostrarTriagem)}
        atalhos={atalhosPaleta}
        itens={itensPaleta}
        onIrPara={irPara}
        abrir={abrirDaPaleta}
      />
      {dialogoConfirmacao}

      {pedindoNome && (
        <NomeModal
          nome={autor}
          onSalvar={nome => { gravarAutor(nome); setAutor(nome); setPedindoNome(false); }}
          onClose={() => setPedindoNome(false)}
        />
      )}

      {pendingUndo && (
        <div className="undo-snackbar" role="status" aria-live="polite">
          <span>Registro excluído.</span>
          <button className="undo-snackbar-action" onClick={handleUndoDelete}>Desfazer</button>
          <button className="undo-snackbar-dismiss" onClick={dismissUndo} aria-label="Fechar aviso">×</button>
        </div>
      )}
    </div>
  );
}

export default App;
