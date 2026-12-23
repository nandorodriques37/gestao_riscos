import { useSessionState } from '../../hooks/useSessionState';
import { useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { normalizarBusca } from '../../lib/trechoBusca';
import type { Density, Pessoa, StoredRiskRecord, StoredTask, Task, TaskStatus, TaskSortKey } from '../../types';
import type { UseTasks } from '../../hooks/useTasks';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { buildTaskRows, type EnrichedTaskRow } from '../../lib/taskRows';
import { chaveDoNome } from '../../lib/nomes';
import { SEM_FRENTE, agruparPorFrente } from '../../lib/agrupamentoFrente';
import { efeitoDaConclusao, textoDoEfeito } from '../../lib/efeitoConclusao';
import { SEM_DONO, agruparPorDono, grupoDaLinha, opcoesDeDono, pessoaDoAutor } from '../../lib/agrupamentoDono';
import { agruparListaPorFila, compararNaFaixa, compararPorFila } from '../../lib/agrupamentoFila';
import { EscolherAgoraModal } from './EscolherAgoraModal';
import { apoioDaSemana, montarSemana, nomeNaSemana, pessoasDaSemana, tituloDaSemana } from '../../lib/minhaSemana';
import { CriarEmLinhaContext, type CriarEmLinha, type PresetRapido } from './criarEmLinha';
import type { GrupoLista } from './gruposDaLista';
import { EscolherAgoraContext } from './escolherAgora';
import { CheckinContext, type Checkin } from './checkin';
import { CheckinPrazoModal } from './CheckinPrazoModal';
import { FaixaCheckin } from './FaixaCheckin';
import { SeletorPessoa } from './SeletorPessoa';
import { pendentesDoCheckin, registrarCheckin, ultimoCheckin } from '../../lib/checkinPrazo';
import { LIMITE_AGORA, acimaDoLimite, contagemNoAgora, ehFila, podeIrParaAgora, type Fila } from '../../lib/filaTarefas';
import { SemAgoraContext } from './semAgora';
import { SelecaoContext, type Selecao } from './selecao';
import { BarraLote } from './BarraLote';
import { ConverterObsModal } from './ConverterObsModal';
import { previaDaConversao, type LinhaDaPrevia } from '../../lib/camposDaObs';
import { agoraNoLote, alternarNaSelecao, alternarVarias, resumoDoLote } from '../../lib/loteTarefas';
import type { AcaoDoLote } from '../../lib/tasksApi';
import { normTaskStatus } from '../../lib/taskCalculations';
import { TAREFA_EM_BRANCO } from '../../lib/tarefaNova';
import { apoioDeTarefas, tituloDeTarefas } from '../../lib/tarefasTitulo';
import { baixarCSV, downloadTasksCSV } from '../../lib/taskCsv';
import { linhasDaPlanilha, planilhaParaCSV, type FiltrosPlanilha, type OrdemPlanilha } from '../../lib/planilhaTarefas';
import { TarefasPlanilha } from './TarefasPlanilha';
import type { CriarNaPlanilha } from './NovaLinhaPlanilha';
import {
  KANBAN_GROUP_BYS, LIST_GROUP_BYS, TASK_VIEWS, readDensity, readEnumPref,
  writeDensity, writePref,
  type KanbanGroupBy, type ListGroupBy, type TaskView,
} from '../../lib/uiPrefs';
import { CabecalhoAba, type Vista } from '../common/CabecalhoAba';
import { RecorteContext } from '../common/recorte';
import { useConfirmacao } from '../common/Confirmacao';
import { plural } from '../../lib/portfolioLabels';
import { saudeTrabalho, semDonoEmRiscoCritico } from '../../lib/portfolioMetrics';
import { computeScore } from '../../lib/calculations';
import {
  SITUACOES, comTipoEscolhido, mesmoTipo, naPilula, naSituacao, tiposDoRecorte,
  type PilulaTarefas, type Situacao,
} from '../../lib/recorteTarefas';
import { FaixaTriagem } from '../TriagemTab/FaixaTriagem';
import { ListaTarefas } from './ListaTarefas';
import { BarraTarefas, type Origem } from './BarraTarefas';
import { TarefasKanban } from './TarefasKanban';
import { TarefaEditModal } from './TarefaEditModal';

const POLL_INTERVAL = 15000;
// Substitui `statusFilter.v1` (pílulas de status, padrão "todos"): a aba passou
// a abrir nas abertas. Chave nova para ninguém herdar o padrão antigo.
const SITUACAO_KEY = 'riskMatrix.tasks.situacao.v1';
// v2: a v1 era gravada a cada montagem, então não dava para distinguir quem
// escolheu "Lista" de quem só nunca mudou — e a Semana virou o padrão de quem
// tem ficha.
const VIEW_KEY = 'riskMatrix.tasks.view.v2';
const VIEW_KEY_V1 = 'riskMatrix.tasks.view.v1';

function lerVistaEscolhida(): TaskView | null {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v === 'string' && (TASK_VIEWS as readonly string[]).includes(v)) return v as TaskView;
    // A v1 era gravada a cada montagem com "lista" (o padrão de então), mas
    // "kanban" nela só chegava por clique: essa escolha atravessa a troca.
    const antigo = localStorage.getItem(VIEW_KEY_V1);
    return antigo && JSON.parse(antigo) === 'kanban' ? 'kanban' : null;
  } catch {
    return null;
  }
}

const VISTAS: readonly Vista<TaskView>[] = [
  { id: 'semana', rotulo: 'Semana', ajuda: 'Uma pessoa por vez, começando por você' },
  { id: 'lista', rotulo: 'Lista', ajuda: 'Uma linha por tarefa, em grupos' },
  { id: 'kanban', rotulo: 'Quadro', ajuda: 'Quadro com colunas arrastáveis' },
  { id: 'planilha', rotulo: 'Planilha', ajuda: 'Uma linha por tarefa, todas as colunas, edição na célula' },
];

const GROUP_BY_KEY = 'riskMatrix.tasks.groupBy.v1';
// v2: o padrão da Lista passou a ser agrupar por fila. Chave nova para quem
// tinha "Sem grupo" gravado não herdar um padrão que nunca escolheu.
const LIST_GROUP_BY_KEY = 'riskMatrix.tasks.listGroupBy.v2';
// Chave própria, não a do Registro: as duas tabelas são lidas em rituais
// diferentes e quem quer a de riscos apertada nem sempre quer esta.
const DENSITY_KEY = 'riskMatrix.tasks.density.v1';
const VINCULO_KEY = 'riskMatrix.tasks.vinculo.v1';

/**
 * Recorte por origem do trabalho. O quadro passou a mostrar tarefa livre e
 * mitigação de risco na mesma lista — são a mesma coisa, distinguidas por
 * `risco_id` —, e são rituais diferentes: acompanhamento do time de um lado,
 * prestação de contas de risco do outro. O filtro é o que faz uma lista só
 * servir aos dois.
 */
const ORIGENS: readonly Origem[] = ['todas', 'risco', 'livres'];
/** As seções fora da semana abrem sozinhas até este tamanho; maiores, a empurrariam. */
const FORA_CURTA = 5;
const FORA_DA_SEMANA = ['sem_prazo', 'mais_adiante'] as const;

/** Quanto o "Concluída · Desfazer" fica na tela. */
const DURACAO_AVISO = 6000;
/** Com a frase sobre o risco há mais o que ler. */
const DURACAO_AVISO_EFEITO = 10000;

interface AvisoConclusao {
  id: string;
  nome: string;
  anterior: TaskStatus;
  /** Mitigação: o que a conclusão fez com o risco dela. */
  efeito: string | null;
}

/**
 * A linha (ou cartão) cuja gravação o servidor recusou pisca em alerta. Pelo
 * DOM e não por estado: a marca dura segundos, e re-renderizar a lista inteira
 * para pôr e tirar um atributo seria o preço errado.
 */
function destacarRecusa(id: string) {
  requestAnimationFrame(() => {
    document.querySelectorAll(`[data-tarefa-id="${id.replace(/"/g, '')}"]`).forEach(el => {
      el.setAttribute('data-recusada', '');
      setTimeout(() => el.removeAttribute('data-recusada'), 4000);
    });
  });
}

interface NovaTarefa {
  task: Task;
  donoId: string | null;
  donoNome: string;
}

function sortValue(row: EnrichedTaskRow, key: TaskSortKey): number | null {
  // Data vira número para caber na mesma comparação. Sem prazo continua no fim,
  // como toda ausência aqui — e é o que se quer: o que não tem data combinada
  // não disputa a atenção com o que vence amanhã.
  if (key === 'prazo') return row.task.prazo ? Date.parse(row.task.prazo) : null;
  return null;
}

interface TarefasTabProps {
  selecionada: string | null;
  onSelecionar: (id: string | null) => void;
  idsDoRecorte?: Set<string> | null;
  /** A chave do recorte que `idsDoRecorte` resolveu. */
  recorte?: string | null;
  /** Nome de quem usa o app — é como "Só as minhas" acha a ficha. */
  autor?: string;
  /** Para o cartão dizer QUAL risco a mitigação segura, e com que criticidade. */
  records: StoredRiskRecord[];
  /** Iniciativas e pessoas: o vínculo de execução e o dono de verdade. */
  pf: UsePortfolio;
  /**
   * O quadro NÃO é mais dono do hook. Ele subiu para o `App` porque o Painel
   * também precisa contar tarefa — e o Painel não monta esta aba. Duas
   * instâncias dariam duas verdades sobre a mesma lista, que é exatamente o
   * argumento que já valia para `usePortfolio`.
   */
  tarefas: UseTasks;
  /** "Abrir o risco →" do modal da mitigação. */
  onAbrirRisco?: (riscoId: string) => void;
}

export function TarefasTab({ records, pf, tarefas, selecionada, onSelecionar, idsDoRecorte, recorte = null, autor = '', onAbrirRisco }: TarefasTabProps) {
  const {
    tasks, loading, error,
    hasPendingWrites, saveStatus, updateTaskById, saveTask, addTask, deleteTaskById,
    addAttachment, removeAttachment,
    refresh, flushPending, clearError, aplicarEmLote, converterObservacoes,
  } = tarefas;

  const avisoDoRecorte = useContext(RecorteContext);
  const editingId = selecionada;
  const setEditingId = onSelecionar;
  const [search, setSearch] = useSessionState('tarefas.busca', '');
  // O campo responde na hora; a lista filtra quando o React tem folga. Com 180
  // linhas, filtrar e redesenhar a cada tecla deixava o cursor para trás.
  const buscaAdiada = useDeferredValue(search);
  // Abertas por padrão: abrir com as concluídas enterrava o que falta fazer. A
  // situação atravessa as sessões; "Atrasadas" e as outras faltas, não.
  const [situacaoGravada] = useState(() => readEnumPref(SITUACAO_KEY, SITUACOES, 'abertas'));
  const [pilulaDaSessao, setPilulaDaSessao] = useSessionState<PilulaTarefas>('tarefas.pilula', situacaoGravada);
  const [tipoFilter, setTipoFilter] = useSessionState('tarefas.tipo', 'Todos');
  // Lista vazia = todas as pessoas. Sessão, como busca e tipo: a URL guarda só
  // destino e seleção.
  const [pessoaFilter, setPessoaFilter] = useSessionState<string[]>('tarefas.pessoas', []);
  const [origem, setOrigem] = useState<Origem>(() => readEnumPref(VINCULO_KEY, ORIGENS, 'todas'));
  function limparFiltros() {
    setSearch('');
    setTipoFilter('Todos');
    setOrigem('todas');
    setPessoaFilter([]);
  }
  // O recorte chega inteiro: um filtro deixado antes tiraria parte dele, e o
  // número do aviso não bateria com as linhas. O que se filtrar depois vale por
  // cima, com uma pílula só dele: ao sair, volta a que estava.
  const [recorteLido, setRecorteLido] = useState<string | null>(null);
  const [pilulaDoRecorte, setPilulaDoRecorte] = useState<PilulaTarefas>('todas');
  if (recorte !== recorteLido) {
    setRecorteLido(recorte);
    if (recorte) { limparFiltros(); setPilulaDoRecorte('todas'); }
  }
  // Padrão: a ordem de trabalho (faixa, depois sinais, depois prazo).
  const [sortKey, setSortKey] = useState<TaskSortKey>('fila');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
  // Só o que a pessoa escolheu; sem escolha, o padrão depende de ela ter ficha
  // (ver `view`, abaixo de `autorId`).
  const [vistaEscolhida, setVistaEscolhida] = useState<TaskView | null>(lerVistaEscolhida);
  const [groupBy, setGroupBy] = useState<KanbanGroupBy>(
    () => readEnumPref(GROUP_BY_KEY, KANBAN_GROUP_BYS, 'fila'),
  );
  const [listGroupBy, setListGroupBy] = useState<ListGroupBy>(
    () => readEnumPref(LIST_GROUP_BY_KEY, LIST_GROUP_BYS, 'fila'),
  );
  // Recolher é o que se faz para ler outra pessoa; dura a sessão, como os filtros.
  // Depois e Encerradas abrem recolhidos: um é o que ninguém prometeu para agora,
  // o outro é contexto, e juntos eram 210 linhas em volta das 20 em jogo.
  const [gruposFechados, setGruposFechados] = useSessionState<string[]>('tarefas.gruposFechados.v2', ['depois', 'encerradas']);
  // Por responsável é o contrário: todos abrem recolhidos, para o time caber numa
  // tela, e o que se guarda é quem foi aberto.
  const [pessoasAbertas, setPessoasAbertas] = useSessionState<string[]>('tarefas.pessoasAbertas', []);
  // Sem a chave até o primeiro clique: aí vale o tamanho da seção ao chegar (`FORA_CURTA`).
  const [foraAbertas, setForaAbertas] = useSessionState<Partial<Record<string, boolean>>>('tarefas.semana.fora', {});
  // Nulo = a semana de quem usa o app. Não atravessa a sessão nem a troca de
  // vista: a Semana sempre abre em "Eu". `ordem` é a da rodada em curso.
  const [outraPessoa, setOutraPessoa] = useState<{ id: string; ordem: string[] } | null>(null);
  // Rascunho de tarefa nova: o modal abre em branco e só cria a linha ao
  // confirmar. O "+ Nova tarefa" de uma coluna do quadro pré-preenche o que a
  // coluna significa (fila, status ou dono).
  const [criando, setCriando] = useState<NovaTarefa | null>(null);
  // "Concluída · Desfazer": o clique errado no círculo voltava a exigir achar a
  // linha de novo (ela some das abertas na hora).
  const [aviso, setAviso] = useState<AvisoConclusao | null>(null);
  // Status de antes de concluir, para reabrir devolver "Em andamento" em vez de
  // sempre "A fazer". Vale na sessão: o banco não guarda o anterior.
  const statusAntes = useRef(new Map<string, TaskStatus>());
  // A última gravação imediata que falhou, para "Tentar novamente" reenviá-la
  // em vez de só reler a lista (a troca de fila se perdia calada).
  const ultimaFalha = useRef<{ id: string; patch: Partial<Task> } | null>(null);
  // Ref, não estado: só o efeito de polling lê isso, e re-renderizar o quadro no
  // meio de um arraste embaralharia os cards por baixo do cursor.
  const draggingRef = useRef(false);
  useEffect(() => { writePref(GROUP_BY_KEY, groupBy); }, [groupBy]);
  useEffect(() => { writePref(LIST_GROUP_BY_KEY, listGroupBy); }, [listGroupBy]);
  useEffect(() => { writePref(VINCULO_KEY, origem); }, [origem]);
  useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => setAviso(a => (a === aviso ? null : a)), aviso.efeito ? DURACAO_AVISO_EFEITO : DURACAO_AVISO);
    return () => clearTimeout(timer);
  }, [aviso]);

  useEffect(() => {
    // Um refresh no meio do arraste reordenaria `tasks` e invalidaria os índices
    // que os cards carregam — por isso o polling espera o drop.
    const canSync = () => !document.hidden && editingId == null && criando == null && !hasPendingWrites() && !draggingRef.current;
    const interval = setInterval(() => { if (canSync()) void refresh(); }, POLL_INTERVAL);
    const onFocus = () => { if (canSync()) void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(interval); window.removeEventListener('focus', onFocus); };
  }, [editingId, criando, hasPendingWrites, refresh]);

  const rows = useMemo(
    () => buildTaskRows(tasks, {
      riscos: records,
      iniciativas: pf.portfolio.iniciativas,
      pessoas: pf.portfolio.pessoas,
    }),
    [tasks, records, pf.portfolio.iniciativas, pf.portfolio.pessoas],
  );

  // O Agora que o servidor vai recusar nem se oferece (select, menu ⋯). Conta
  // no quadro inteiro: as vagas são da pessoa, não do que está na tela.
  const motivoSemAgora = useMemo(() => (row: EnrichedTaskRow): string | null => {
    if (row.fila === 'agora') return null;
    const dono = row.task.dono_id ?? null;
    const pode = podeIrParaAgora(tasks, dono);
    if (pode.ok) return null;
    return pode.motivo === 'sem_dono'
      ? 'pede dono'
      : `cheio, ${contagemNoAgora(tasks, dono as string)} de ${LIMITE_AGORA}`;
  }, [tasks]);

  const [confirmar, dialogoConfirmacao] = useConfirmacao();
  const atrasadas = useMemo(() => rows.filter(r => r.atrasada).length, [rows]);
  // A lista de sugestão passa a ser o cadastro de pessoas, não os nomes que
  // por acaso já aparecem no quadro: é assim que se para de criar ficha nova
  // por diferença de grafia.
  const responsavelOptions = useMemo(
    () => pf.portfolio.pessoas.map(p => p.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [pf.portfolio.pessoas],
  );

  const pessoaOptions = useMemo(() => opcoesDeDono(rows, pf.portfolio.pessoas), [rows, pf.portfolio.pessoas]);
  const autorId = useMemo(() => pessoaDoAutor(autor, pf.portfolio.pessoas)?.id ?? null, [autor, pf.portfolio.pessoas]);
  // Quem ficou sem ficha não tem a pílula "Minhas" na barra para soltar.
  const pilulaDaAba = pilulaDaSessao === 'minhas' && !autorId ? 'abertas' : pilulaDaSessao;
  const pilula = recorte ? pilulaDoRecorte : pilulaDaAba;
  const situacaoDaAba: Situacao = pilulaDaAba === 'encerradas' || pilulaDaAba === 'todas' ? pilulaDaAba : 'abertas';
  useEffect(() => { writePref(SITUACAO_KEY, situacaoDaAba); }, [situacaoDaAba]);

  // Modal: todos os tipos já usados, sem grafias repetidas. Filtro: só os que
  // têm linha na situação escolhida — mais o que está filtrando agora.
  const tipoOptions = useMemo(() => tiposDoRecorte(rows), [rows]);
  const frentes = useMemo(
    () => comTipoEscolhido(tiposDoRecorte(rows.filter(r => naSituacao(r, recorte ? 'todas' : situacaoDaAba))), tipoFilter),
    [rows, recorte, situacaoDaAba, tipoFilter],
  );
  // Semana é padrão para quem tem ficha; sem ficha não há "minhas", e a
  // escolha gravada de Semana cai na Lista.
  const view: TaskView = vistaEscolhida === 'semana' && !autorId ? 'lista'
    : vistaEscolhida ?? (autorId ? 'semana' : 'lista');
  // Um recorte vale na Lista, no Quadro e na Planilha. A Semana só mostra o que
  // é de uma pessoa, e o aviso mentiria sobre ela: quem abriria nela cai na
  // Lista (sem mexer na preferência gravada), e ir para ela solta o recorte.
  if (idsDoRecorte && view === 'semana') setVistaEscolhida('lista');
  const setView = (v: TaskView) => {
    if (v === 'semana') avisoDoRecorte?.limpar();
    if (v !== view) setOutraPessoa(null);
    setVistaEscolhida(v);
    writePref(VIEW_KEY, v);
  };
  const pessoasNaSemana = useMemo(
    () => (autorId ? pessoasDaSemana(rows, pf.portfolio.pessoas, autorId, outraPessoa?.ordem) : []),
    [rows, pf.portfolio.pessoas, autorId, outraPessoa],
  );
  // Ficha mesclada ou excluída no meio da rodada: a semana volta a ser a de quem usa o app.
  const semanaDe = pessoasNaSemana.find(p => p.id === outraPessoa?.id)?.id ?? autorId;
  const nomeDaSemana = semanaDe === autorId ? null : nomeNaSemana(semanaDe!, pf.portfolio.pessoas);
  const semana = useMemo(() => (semanaDe ? montarSemana(rows, semanaDe, nomeDaSemana) : []), [rows, semanaDe, nomeDaSemana]);
  function verSemanaDe(id: string) {
    // Em "Eu" a ordem volta a ser a do momento: ali começa a próxima rodada.
    setOutraPessoa(id === autorId ? null : { id, ordem: pessoasNaSemana.map(p => p.id) });
  }
  /** Pela faixa da pessoa, na Lista: troca a vista sem mexer na preferida. */
  function irParaSemanaDe(id: string) {
    avisoDoRecorte?.limpar();
    setVistaEscolhida('semana');
    verSemanaDe(id);
    chegouPelaFaixa.current = true;
  }
  // O botão sai da tela com a Lista: sem isto a Semana abria no meio da rolagem e
  // o foco se perdia. No seletor, o leitor de tela ouve de quem é a semana.
  const chegouPelaFaixa = useRef(false);
  useEffect(() => {
    if (view !== 'semana' || !chegouPelaFaixa.current) return;
    chegouPelaFaixa.current = false;
    window.scrollTo({ top: 0 });
    document.querySelector<HTMLElement>('.semana-pessoa')?.focus({ preventScroll: true });
  }, [view]);
  // Ficha mesclada ou excluída sai do recorte: filtrar por ela esvaziaria a
  // tela sem nada à vista que explique.
  const pessoasNoFiltro = useMemo(() => {
    const ids = new Set(pessoaOptions.map(o => o.id));
    return pessoaFilter.filter(id => ids.has(id));
  }, [pessoaFilter, pessoaOptions]);

  const total = tasks.length;
  // Sem dono sai da mesma conta do Painel: o título não pode contar uma coisa
  // que o Painel chama de outra.
  const saude = useMemo(() => saudeTrabalho(tasks), [tasks]);
  const semDonoCritico = useMemo(() => {
    const scorePorId = new Map(records.map(r => [r.id, computeScore(r)]));
    return semDonoEmRiscoCritico(tasks, id => scorePorId.get(id) ?? null);
  }, [tasks, records]);
  const titulo = tituloDeTarefas({
    total, atrasadas, semDono: saude.semDono, semDonoEmRiscoCritico: semDonoCritico,
  });

  // O texto em que a busca procura, já sem acento e sem caixa, uma vez por
  // linha — não a cada tecla. O nome do risco entra: procurar pelo risco é
  // como se chega à mitigação.
  const textoDeBusca = useMemo(() => new Map(rows.map(row => [row.idx, normalizarBusca([
    row.task.tipo, row.task.tarefa, row.task.detalhes, row.dono, row.task.obs,
    row.task.quem_aguarda ?? '', row.task.origem ?? '',
    row.vinculo?.risco ?? '', row.vinculo?.iniciativa ?? '',
  ].join(' ').replace(/\s+/g, ' '))])), [rows]);

  // O que passa pelo recorte, pela busca e pelos filtros, antes da pílula: é
  // sobre isto que cada pílula conta, para o número nunca depender dela mesma.
  const baseRows = useMemo(() => {
    const q = normalizarBusca(buscaAdiada.trim());
    const pessoas = pessoasNoFiltro.length > 0 ? new Set(pessoasNoFiltro) : null;
    return rows.filter(row => {
      if (idsDoRecorte && !idsDoRecorte.has(row.task.id)) return false;
      if (tipoFilter !== 'Todos' && !mesmoTipo(row.task.tipo, tipoFilter)) return false;
      if (origem === 'risco' && row.vinculo == null) return false;
      if (origem === 'livres' && row.vinculo != null) return false;
      if (pessoas && !pessoas.has(grupoDaLinha(row))) return false;
      if (!q) return true;
      return textoDeBusca.get(row.idx)?.includes(q) ?? false;
    });
  }, [rows, textoDeBusca, idsDoRecorte, buscaAdiada, tipoFilter, origem, pessoasNoFiltro]);

  const listaPorPessoa = view === 'lista' && listGroupBy === 'responsavel';
  const visibleRows = useMemo(() => {
    let result = baseRows.filter(row => naPilula(row, pilula, autorId));
    // Por responsável o cabeçalho é o das pessoas e não ordena: vale a ordem de trabalho.
    if (listaPorPessoa) return result.slice().sort(compararPorFila);
    if (sortKey === 'fila') {
      const dir = sortDir === 'asc' ? 1 : -1;
      result = result.slice().sort((a, b) => compararPorFila(a, b) * dir);
    } else if (sortKey) {
      const dir = sortDir === 'asc' ? 1 : -1;
      result = result.slice().sort((a, b) => {
        const va = sortValue(a, sortKey);
        const vb = sortValue(b, sortKey);
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        return (va - vb) * dir;
      });
    }
    return result;
  }, [baseRows, pilula, autorId, sortKey, sortDir, listaPorPessoa]);

  // Recortada, a lista abre todos os grupos: recolher esconderia o que o filtro achou.
  const recortada = recorte != null || buscaAdiada.trim() !== '' || (pilula !== 'abertas' && pilula !== 'todas')
    || tipoFilter !== 'Todos' || origem !== 'todas' || pessoasNoFiltro.length > 0;

  // No quadro todo, não só na tela: as vagas são da pessoa.
  const excesso = useMemo(() => acimaDoLimite(tasks, pf.portfolio.pessoas), [tasks, pf.portfolio.pessoas]);

  // Planilha: filtro por coluna e ordem próprios, sobre o recorte da aba. O
  // CSV e a contagem saem das MESMAS linhas que a grade mostra.
  const [filtrosPlanilha, setFiltrosPlanilha] = useSessionState<FiltrosPlanilha>('tarefas.planilha.filtros', {});
  const [ordemPlanilha, setOrdemPlanilha] = useSessionState<OrdemPlanilha | null>('tarefas.planilha.ordem', null);
  const linhasPlanilha = useMemo(
    () => (view === 'planilha' ? linhasDaPlanilha(visibleRows, filtrosPlanilha, ordemPlanilha) : []),
    [view, visibleRows, filtrosPlanilha, ordemPlanilha],
  );

  // Agrupar é só apresentação: os grupos saem das linhas que já passaram pela
  // busca, pelos filtros e pela ordenação — e o CSV continua sendo visibleRows.
  const grupos = useMemo(() => {
    // As vagas do Agora são contadas no quadro TODO (`rows`), não na tela: com
    // o filtro de status em "A fazer" o Agora de quem está em andamento
    // pareceria vazio.
    if (listGroupBy === 'responsavel') return agruparPorDono(visibleRows, pf.portfolio.pessoas, rows);
    // Quem ordenou por prazo pediu aquela ordem dentro de cada faixa.
    if (listGroupBy === 'fila') return agruparListaPorFila(visibleRows, { ordenar: sortKey === 'fila' || sortKey == null });
    if (listGroupBy === 'frente') return agruparPorFrente(visibleRows, { ordenar: sortKey == null });
    return null;
  }, [listGroupBy, visibleRows, rows, pf.portfolio.pessoas, sortKey]);

  const fechadosNaLista = useMemo(() => (listaPorPessoa && grupos
    ? grupos.map(g => g.id).filter(id => !pessoasAbertas.includes(id))
    : gruposFechados), [listaPorPessoa, grupos, pessoasAbertas, gruposFechados]);

  function handleToggleGrupo(id: string) {
    const gravar = listaPorPessoa ? setPessoasAbertas : setGruposFechados;
    gravar(prev => (prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]));
  }

  /** Crescente, decrescente e de volta à ordem de trabalho (Agora, Próximo, Depois). */
  function handleSort(key: NonNullable<TaskSortKey>) {
    if (sortKey !== key) { setSortKey(key); setSortDir('asc'); }
    else if (sortDir === 'asc') setSortDir('desc');
    else { setSortKey('fila'); setSortDir('asc'); }
  }

  function handleOpenEdit(idx: number) {
    const t = tasks[idx];
    if (t) setEditingId(t.id);
  }

  // Conclusão em um clique na própria linha: grava na hora (mesmo caminho do
  // modal), sem abrir os detalhes, e oferece desfazer por alguns segundos.
  // Reabrir devolve o status de antes da conclusão, quando ele é conhecido.
  function handleToggleConcluida(idx: number) {
    const t = tasks[idx];
    if (!t) return;
    const atual = normTaskStatus(t.status) as TaskStatus;
    if (atual === 'Concluída') {
      const anterior = statusAntes.current.get(t.id) ?? 'A fazer';
      statusAntes.current.delete(t.id);
      setAviso(null);
      updateTaskById(t.id, { status: anterior });
      void flushPending();
      return;
    }
    statusAntes.current.set(t.id, atual);
    updateTaskById(t.id, { status: 'Concluída' });
    void flushPending();
    // Calculado ANTES da gravação, sobre a lista como está: a régua é a da
    // Fila de decisão (`estadoTratamento`).
    const efeito = efeitoDaConclusao(t, tasks, records.find(r => r.id === t.risco_id), pf.portfolio.iniciativas);
    setAviso({ id: t.id, nome: t.tarefa || 'Tarefa sem título', anterior: atual, efeito: efeito ? textoDoEfeito(efeito) : null });
  }

  function desfazerConclusao() {
    if (!aviso) return;
    statusAntes.current.delete(aviso.id);
    updateTaskById(aviso.id, { status: aviso.anterior });
    void flushPending();
    setAviso(null);
  }

  /**
   * Gravação imediata pela linha (fila, dono). Uma recusa deixa a tarefa onde
   * estava; a mensagem do servidor vai para o aviso fixo na base da tela — o
   * banner no topo ficava fora da vista com a página rolada — e a linha
   * recusada pisca em alerta, para se ver QUAL não mudou.
   */
  async function gravarJa(id: string, patch: Partial<Task>): Promise<boolean> {
    clearError();
    const ok = await saveTask(id, patch);
    if (ok) {
      if (ultimaFalha.current?.id === id) ultimaFalha.current = null;
      return true;
    }
    ultimaFalha.current = { id, patch };
    destacarRecusa(id);
    return false;
  }

  // "Escolher 3": as abertas da pessoa no Agora, no quadro TODO (não só na
  // tela), na ordem da faixa — a sugestão é a mesma régua da Lista.
  const [escolhendoAgora, setEscolhendoAgora] = useState<string | null>(null);
  const linhasDoAgora = useMemo(() => (
    escolhendoAgora == null ? [] : rows
      .filter(r => r.task.dono_id === escolhendoAgora && r.fila === 'agora'
        && r.normSt !== 'Concluída' && r.normSt !== 'Cancelada')
      .sort(compararNaFaixa)
  ), [rows, escolhendoAgora]);

  /** Move uma por vez: a recusa de uma não desfaz as outras. Devolve as falhas. */
  async function moverParaProximo(ids: string[]): Promise<number> {
    let falhas = 0;
    for (const id of ids) {
      if (!(await gravarJa(id, { fila: 'proximo' }))) falhas += 1;
    }
    return falhas;
  }

  // Criação em linha ("+ Nova" da faixa): o grupo diz fila, dono e frente. Agora
  // cheio, Encerradas, Sem dono, Atrasadas e Sem prazo não oferecem — o servidor
  // recusaria, ou a tarefa nasceria fora do grupo onde foi pedida.
  function presetDoGrupo(g: GrupoLista): PresetRapido | null {
    let preset: PresetRapido | null = null;
    if ('tipoGrupo' in g && g.tipoGrupo === 'fila') {
      preset = g.id === 'encerradas' ? null : { fila: g.id, dono_id: autorId, tipo: '' };
    } else if ('tipoGrupo' in g && g.tipoGrupo === 'frente') {
      preset = { fila: 'depois', dono_id: autorId, tipo: g.id === SEM_FRENTE ? '' : g.nome };
    } else if ('tipoGrupo' in g && g.tipoGrupo === 'semana') {
      // As outras seções não dizem o que a tarefa nova seria.
      preset = g.id === 'agora' || g.id === 'vence'
        ? { fila: g.id === 'agora' ? 'agora' : 'proximo', dono_id: g.donoId, tipo: '' }
        : null;
    } else {
      preset = g.semDono ? null : { fila: 'depois', dono_id: g.id, tipo: '' };
    }
    if (preset?.fila === 'agora' && preset.dono_id && !podeIrParaAgora(tasks, preset.dono_id).ok) return null;
    return preset;
  }

  async function criarRapido(preset: PresetRapido, titulo: string, prazo: string, donoId: string): Promise<string | null> {
    try {
      await addTask({ ...TAREFA_EM_BRANCO, tipo: preset.tipo, fila: preset.fila, tarefa: titulo, prazo, dono_id: donoId });
      return null;
    } catch (e) {
      return e instanceof Error && e.message ? e.message : 'Não foi possível criar a tarefa. Tente de novo.';
    }
  }

  const criarNaPlanilha: CriarNaPlanilha = ({ titulo, prazo, donoId, frente }) =>
    criarRapido({ fila: 'depois', dono_id: donoId, tipo: frente }, titulo, prazo, donoId);

  const criarEmLinha: CriarEmLinha = {
    presetDoGrupo,
    criar: criarRapido,
    pessoas: pf.portfolio.pessoas.filter(p => p.ativo),
  };

  // Check-in de prazo: a lista congela ao abrir — o polling não troca a
  // tarefa da vez no meio do roteiro.
  const [checkin, setCheckin] = useState<{ donoId: string; linhas: EnrichedTaskRow[] } | null>(null);
  const contextoCheckin: Checkin = {
    pendentes: donoId => pendentesDoCheckin(rows, donoId).length,
    abrir: donoId => setCheckin({ donoId, linhas: pendentesDoCheckin(rows, donoId) }),
  };

  async function tentarDeNovo() {
    const falha = ultimaFalha.current;
    clearError();
    if (falha) {
      await gravarJa(falha.id, falha.patch);
      return;
    }
    // Sem gravação imediata pendente: reenvia o que estiver na fila de
    // gravação e relê a lista.
    await flushPending();
    await refresh();
  }

  /**
   * Troca a fila de uma tarefa. Grava na hora, sem otimismo: a tela só mostra a
   * faixa nova depois que o servidor aceita. É de propósito — o servidor é quem
   * sabe se o Agora da pessoa está cheio, e uma recusa (422) deixa a tarefa onde
   * estava, com a mensagem dele no aviso de erro da aba (`error`).
   */
  async function handleFila(idx: number, fila: Fila): Promise<boolean> {
    const t = tasks[idx];
    if (!t || t.fila === fila) return true;
    return gravarJa(t.id, { fila });
  }

  /** "definir prazo →" na própria linha — mesma gravação imediata, mesma recusa. */
  async function handlePrazo(idx: number, prazo: string): Promise<boolean> {
    const t = tasks[idx];
    if (!t || t.prazo === prazo) return true;
    return gravarJa(t.id, { prazo });
  }

  /** "Declarar dono" na própria linha — mesma gravação imediata, mesma recusa. */
  async function handleDono(idx: number, pessoaId: string): Promise<boolean> {
    const t = tasks[idx];
    if (!t) return false;
    return gravarJa(t.id, { dono_id: pessoaId });
  }

  /**
   * Drop de um card no quadro. Por fila, troca `fila` (e uma recusa do servidor
   * deixa o card na coluna de origem); por status, grava o campo direto; por
   * responsável, passa por confirmação.
   */
  function handleMove(idx: number, columnId: string) {
    const t = tasks[idx];
    if (!t) return;

    if (groupBy === 'responsavel') {
      void passarPara(idx, columnId);
      return;
    }

    if (groupBy === 'fila') {
      if (ehFila(columnId)) void handleFila(idx, columnId);
      return;
    }

    // Por frente, o destino é a grafia que a coluna mostra; "Sem frente" limpa.
    if (groupBy === 'frente') {
      void gravarJa(t.id, { tipo: tipoDaColuna(columnId) });
      return;
    }

    updateTaskById(t.id, { status: columnId });
    void flushPending();
  }

  /**
   * Quadro por responsável: soltar o card em outra coluna troca o dono. Pede
   * confirmação porque o arraste é fácil de errar e a troca muda de quem se
   * cobra a entrega — o diálogo nomeia as duas pessoas.
   */
  async function passarPara(idx: number, destino: string) {
    const t = tasks[idx];
    const row = rows.find(r => r.idx === idx);
    if (!t || !row || grupoDaLinha(row) === destino) return;
    const novo = destino === SEM_DONO ? null : destino;
    const nomeNovo = novo ? pf.portfolio.pessoas.find(p => p.id === novo)?.nome ?? 'outra pessoa' : null;
    const nome = t.tarefa || 'tarefa sem título';
    const de = row.task.dono_id ? `sai de ${row.dono}` : 'está sem dono';
    const ok = await confirmar({
      titulo: nomeNovo ? `Passar para ${nomeNovo}?` : 'Deixar sem dono?',
      consequencia: nomeNovo
        ? `"${nome}" ${de} e passa para ${nomeNovo}. O status continua ${row.normSt}.`
        : `"${nome}" sai de ${row.dono} e passa a contar como sem dono. O status continua ${row.normSt}.`,
      rotuloConfirmar: nomeNovo ? `Passar para ${nomeNovo.split(' ')[0]}` : 'Deixar sem dono',
      // Trocar de dono não destrói nada: botão da marca, não de perigo.
      perigo: false,
    });
    if (!ok) return;
    updateTaskById(t.id, { dono_id: novo });
    void flushPending();
  }

  /** Status pelo menu ⋯ do card, quando as colunas do quadro são pessoas. */
  function handleStatus(idx: number, status: TaskStatus) {
    const t = tasks[idx];
    if (!t || normTaskStatus(t.status) === status) return;
    updateTaskById(t.id, { status });
    void flushPending();
  }

  /**
   * Excluir mitigação não é o mesmo que excluir tarefa: some do plano de ação
   * do risco e muda o estado de tratamento dele, que é o número que vai ao
   * comitê. O aviso diz de qual risco se trata.
   */
  function confirmarExclusao(idx: number): Promise<boolean> {
    const row = rows.find(r => r.idx === idx);
    const t = row?.task;
    const vinculo = row?.vinculo;
    const nome = t?.tarefa || 'tarefa sem título';
    const anexos = t?.anexos?.length ?? 0;
    const sobreAnexos = anexos > 0 ? ` ${plural(anexos, 'O anexo vai', 'Os ' + anexos + ' anexos vão')} junto.` : '';
    if (!vinculo) {
      return confirmar({
        titulo: `Excluir "${nome}"?`,
        consequencia: `Ela some do quadro.${sobreAnexos}`,
        rotuloConfirmar: 'Excluir tarefa',
      });
    }
    return confirmar({
      titulo: `Excluir a mitigação "${nome}"?`,
      consequencia: `Ela sai do plano de ação do risco "${vinculo.risco || 'sem título'}", e o estado de tratamento dele muda — é o número que vai ao comitê.${sobreAnexos}`,
      rotuloConfirmar: 'Excluir mitigação',
    });
  }


  // Abre o modal com RASCUNHO. A linha só nasce no banco em `handleCriar`,
  // quando a pessoa confirma: criar antes deixava uma tarefa vazia para trás
  // cada vez que o modal era fechado sem preencher.
  function handleAddRow(columnId?: string) {
    setEditingId(null);
    setCriando(columnId ? presetDaColuna(columnId) : { task: TAREFA_EM_BRANCO, donoId: null, donoNome: '' });
  }

  /** O que a coluna do quadro promete: nascer nela. */
  /** A grafia da frente (coluna do quadro), a mesma que o cabeçalho mostra. */
  function tipoDaColuna(columnId: string): string {
    if (columnId === SEM_FRENTE) return '';
    return agruparPorFrente(rows, { ordenar: false }).find(g => g.id === columnId)?.nome ?? '';
  }

  function presetDaColuna(columnId: string): NovaTarefa {
    const base: NovaTarefa = { task: TAREFA_EM_BRANCO, donoId: null, donoNome: '' };
    if (view !== 'kanban') return base;
    if (groupBy === 'fila' && ehFila(columnId)) return { ...base, task: { ...TAREFA_EM_BRANCO, fila: columnId } };
    if (groupBy === 'status') {
      return { ...base, task: { ...TAREFA_EM_BRANCO, status: columnId === 'A fazer' ? '' : columnId } };
    }
    if (groupBy === 'frente') return { ...base, task: { ...TAREFA_EM_BRANCO, tipo: tipoDaColuna(columnId) } };
    if (groupBy === 'responsavel' && columnId !== SEM_DONO) {
      const pessoa = pf.portfolio.pessoas.find(p => p.id === columnId);
      if (pessoa) return { ...base, donoId: pessoa.id, donoNome: pessoa.nome };
    }
    return base;
  }

  async function handleCriar(patch: Partial<Task>, donoNome?: string): Promise<boolean> {
    const preset = criando ?? { task: TAREFA_EM_BRANCO, donoId: null, donoNome: '' };
    // O modal só manda o que mudou em relação ao rascunho que recebeu: o que
    // veio da coluna (fila, status, dono) e ficou como estava não está no patch.
    const dono_id = donoNome !== undefined ? await resolverDono(donoNome) : preset.donoId;
    // Erro do servidor (422 incluído) sobe como exceção: o modal mostra a
    // mensagem e mantém o rascunho.
    await addTask({ ...preset.task, ...patch, dono_id });
    return true;
  }

  function handleCloseModal() {
    setEditingId(null);
  }

  /**
   * Nome digitado vira pessoa: casa com uma ficha existente ignorando acento e
   * caixa, ou cadastra uma nova. É a mesma regra do editor de plano de ação —
   * comparar pela grafia crua é o que criou 11 fichas para 8 pessoas.
   */
  async function resolverDono(nome: string): Promise<string | null> {
    const limpo = nome.trim();
    if (!limpo) return null;
    const chave = chaveDoNome(limpo);
    const existente = pf.portfolio.pessoas.find(p => chaveDoNome(p.nome) === chave);
    if (existente) return existente.id;
    const nova = await pf.criarERetornar<Pessoa>('pessoas', { nome: limpo, ativo: true });
    if (!nova) throw new Error('Não foi possível cadastrar o responsável. Seu rascunho foi mantido.');
    return nova.id;
  }

  /**
   * Grava o rascunho do modal num PATCH só: estaciona o patch e força o flush,
   * reutilizando saveStatus/conflito/retry do hook.
   *
   * O dono entra no MESMO patch. Resolver o nome e gravar à parte fazia duas
   * gravações na mesma ação, com a mesma versão esperada — a segunda voltava
   * 409 e o dono se perdia calado.
   */
  async function handleCommitEdit(id: string, patch: Partial<Task>, donoNome?: string, version?: number) {
    const completo: Partial<Task> = { ...patch };
    if (donoNome !== undefined) completo.dono_id = await resolverDono(donoNome);
    return saveTask(id, completo, version);
  }

  async function handleDeleteFromModal() {
    if (!editingId) return;
    const idx = tasks.findIndex(t => t.id === editingId);
    if (!(await confirmarExclusao(idx))) return;
    const id = editingId;
    setEditingId(null);
    await deleteTaskById(id);
  }

  // ---------- Seleção múltipla (Lista) ----------
  // O modo vive só na tela: sair da Lista ou recarregar desliga. Marcadas
  // escondidas pelo filtro não recebem a ação — a barra conta e aplica só às
  // que estão na tela, para ninguém mexer no que não está vendo.
  const [selecionando, setSelecionando] = useState(false);
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(() => new Set());
  const ancora = useRef<string | null>(null);
  const [loteOcupado, setLoteOcupado] = useState(false);
  const [loteErro, setLoteErro] = useState<string | null>(null);
  const [loteAviso, setLoteAviso] = useState<string | null>(null);
  const emLista = view === 'lista';
  const selecaoAtiva = selecionando && emLista;
  const idsVisiveis = useMemo(() => visibleRows.map(r => r.task.id), [visibleRows]);
  // Ordem da tela para o Shift: grupos abertos, na ordem dos grupos.
  const ordemNaTela = useMemo(() => (grupos
    ? grupos.filter(g => recortada || !fechadosNaLista.includes(g.id)).flatMap(g => g.linhas.map(r => r.task.id))
    : idsVisiveis), [grupos, recortada, fechadosNaLista, idsVisiveis]);
  const marcadasNaTela = useMemo(() => idsVisiveis.filter(id => marcadas.has(id)), [idsVisiveis, marcadas]);

  function alternarModoLote() {
    setSelecionando(v => !v);
    setMarcadas(new Set());
    ancora.current = null;
    setLoteErro(null);
    setLoteAviso(null);
  }

  const selecao: Selecao = useMemo(() => ({
    ativa: selecaoAtiva,
    marcadas,
    alternar: (id, intervalo) => {
      // A âncora é lida AGORA: o updater roda depois, já com a nova.
      const de = ancora.current;
      setMarcadas(m => alternarNaSelecao(m, id, ordemNaTela, de, intervalo));
      ancora.current = id;
      setLoteErro(null);
    },
    alternarGrupo: ids => { setMarcadas(m => alternarVarias(m, ids)); setLoteErro(null); },
  }), [selecaoAtiva, marcadas, ordemNaTela]);

  // Esc sai da seleção — só sem diálogo aberto, que tem o próprio Esc.
  useEffect(() => {
    if (!selecaoAtiva) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return;
      setSelecionando(false);
      setMarcadas(new Set());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecaoAtiva]);

  const motivoAgoraNoLote = (acao: { fila: Fila } | { dono_id: string }) =>
    agoraNoLote(tasks, marcadasNaTela, acao, pf.portfolio.pessoas);

  async function aplicarLote(acao: AcaoDoLote) {
    const ids = marcadasNaTela;
    if (ids.length === 0) return;
    if ('status' in acao) {
      const abertas = rows.filter(r => ids.includes(r.task.id) && r.normSt !== 'Concluída' && r.normSt !== 'Cancelada');
      const mitigacoes = abertas.filter(r => r.task.risco_id).length;
      const ok = await confirmar({
        titulo: `Concluir ${plural(ids.length, 'tarefa', 'tarefas')}?`,
        consequencia: mitigacoes > 0
          ? `${plural(mitigacoes, 'delas é mitigação', 'delas são mitigações')} de risco: o estado de tratamento dos riscos muda junto.`
          : 'Elas saem das abertas. Dá para reabrir uma a uma pelo glifo da linha.',
        rotuloConfirmar: `Concluir ${ids.length}`,
        perigo: false,
      });
      if (!ok) return;
    }
    setLoteOcupado(true);
    setLoteErro(null);
    setLoteAviso(null);
    const erro = await aplicarEmLote(ids, acao);
    setLoteOcupado(false);
    if (erro) {
      setLoteErro(erro);
      return;
    }
    setLoteAviso(resumoDoLote(acao, ids.length, pf.portfolio.pessoas));
    setMarcadas(new Set());
    ancora.current = null;
  }

  // Conversão das Observações: a prévia congela ao abrir.
  const pendentesDaConversao = useMemo(() => previaDaConversao(tasks).length, [tasks]);
  const [previaObs, setPreviaObs] = useState<LinhaDaPrevia<StoredTask>[] | null>(null);

  const editingTask = editingId != null ? tasks.find(t => t.id === editingId) ?? null : null;
  const editingRow = editingId != null ? rows.find(r => r.task.id === editingId) ?? null : null;
  const showLoading = loading && tasks.length === 0;

  const emSemana = view === 'semana' && semanaDe != null;
  const semanaRows = useMemo(() => semana.flatMap(g => g.linhas), [semana]);
  const tituloDaVista = emSemana ? tituloDaSemana(semana, nomeDaSemana) : titulo;
  const apoio = useMemo(() => apoioDeTarefas(rows), [rows]);
  const contagem = `${view === 'planilha' ? linhasPlanilha.length : visibleRows.length} de ${rows.length}`;
  // O padrão é o tamanho ao chegar em cada pessoa, não o de agora: dar prazo a uma
  // tarefa aumenta "Mais adiante", que se fecharia no meio da leitura. Enquanto o
  // servidor não respondeu, a lista é a do cache e o padrão ainda acompanha.
  const [foraLongas, setForaLongas] = useState<{ de: string; ids: string[] } | null>(null);
  const longasAgora = FORA_DA_SEMANA.filter(id => (semana.find(g => g.id === id)?.linhas.length ?? 0) > FORA_CURTA);
  const chegou = emSemana && foraLongas?.de === semanaDe;
  if (emSemana && !loading && !chegou) setForaLongas({ de: semanaDe, ids: longasAgora });
  const longas: string[] = chegou ? foraLongas!.ids : longasAgora;
  const foraFechadas: string[] = FORA_DA_SEMANA.filter(id => !(foraAbertas[id] ?? !longas.includes(id)));
  const fechadosNaSemana = [...gruposFechados, ...foraFechadas];
  function alternarNaSemana(id: string) {
    if ((FORA_DA_SEMANA as readonly string[]).includes(id)) setForaAbertas(f => ({ ...f, [id]: foraFechadas.includes(id) }));
    else handleToggleGrupo(id);
  }
  const todosFechados = grupos != null && grupos.every(g => fechadosNaLista.includes(g.id));
  function alternarTodos() {
    const ids = grupos!.map(g => g.id);
    if (listaPorPessoa) setPessoasAbertas(todosFechados ? ids : []);
    else setGruposFechados(todosFechados ? [] : ids);
  }
  const acoesDaLinha = {
    onOpen: handleOpenEdit, onToggleConcluida: handleToggleConcluida,
    onFila: handleFila, onDono: handleDono, onPrazo: handlePrazo, onStatus: handleStatus,
  };

  /** Exporta as linhas que a vista mostra; a Planilha, com as colunas dela. */
  function exportarCsv() {
    if (view === 'planilha') baixarCSV(planilhaParaCSV(linhasPlanilha), 'planilha-de-tarefas.csv');
    else downloadTasksCSV(emSemana ? semanaRows : visibleRows);
  }

  const emptyMessage = rows.length === 0
    ? 'Nenhuma tarefa cadastrada'
    : visibleRows.length === 0
      ? 'Nenhuma tarefa com esses filtros'
      : undefined;
  const emptyHint = rows.length === 0
    ? 'Tarefa livre e mitigação de risco moram aqui. Use "+ Nova tarefa" para começar.'
    : `A busca e os recortes não encontram nada entre as ${plural(rows.length, 'tarefa', 'tarefas')}. Limpe um deles para ver o resto.`;

  return (
    <SemAgoraContext.Provider value={motivoSemAgora}>
    <EscolherAgoraContext.Provider value={setEscolhendoAgora}>
    <CriarEmLinhaContext.Provider value={criarEmLinha}>
    <CheckinContext.Provider value={contextoCheckin}>
    <SelecaoContext.Provider value={selecao}>
    <div className="tab-page tarefas-page" data-selecionando={selecaoAtiva || undefined}>

      {showLoading ? (
        <div className="app-loading">Carregando tarefas…</div>
      ) : (
        <>
          <CabecalhoAba
            aba="tarefas"
            titulo={<>{tituloDaVista.antes}{tituloDaVista.alarme && <em>{tituloDaVista.alarme}</em>}{tituloDaVista.depois}</>}
            subtitulo={emSemana ? apoioDaSemana(semana) : apoio}
            subtituloNoCelular={emSemana}
            controle={emSemana && pessoasNaSemana.length > 1 && (
              <SeletorPessoa pessoas={pessoasNaSemana} autorId={autorId!} valor={semanaDe} onMudar={verSemanaDe} />
            )}
            vistas={{
              rotulo: 'Modo de visualização',
              valor: view,
              // "Semana" só para quem tem ficha: sem ela não há "minhas".
              opcoes: VISTAS.filter(v => v.id !== 'semana' || autorId != null),
              onMudar: setView,
            }}
            ocasionais={pendentesDaConversao > 0
              ? {
                rotulo: 'Mais',
                acoes: [
                  { rotulo: '↓ Exportar CSV', ajuda: 'Exporta as linhas que estão na tela', onClick: exportarCsv },
                  // Some quando não há o que converter: é uma faxina, não um recurso.
                  { rotulo: `Preencher a partir das Observações · ${pendentesDaConversao}`, onClick: () => setPreviaObs(previaDaConversao(tasks)) },
                ],
              }
              : { acoes: [{ rotulo: '↓ CSV', ajuda: 'Exporta as linhas que estão na tela', onClick: exportarCsv }] }}
            principal={{ rotulo: '+ Nova tarefa', onClick: () => handleAddRow() }}
            faixa={emSemana && (
              <FaixaCheckin
                pendentes={pendentesDoCheckin(rows, semanaDe)}
                ultimo={ultimoCheckin(semanaDe)}
                com={nomeDaSemana}
                onAbrir={() => contextoCheckin.abrir(semanaDe)}
              />
            )}
          />

          {dialogoConfirmacao}

          {/* Semana é foco: sem a faixa da Triagem e sem filtros — só o que é da
              pessoa. */}
          {emSemana ? (
            <div className="rol-pagina">
              {/* A chave é a pessoa: um "+ Nova" aberto não pode criar para a seguinte. */}
              <ListaTarefas
                key={semanaDe} rows={semanaRows} grupos={semana} por="semana" density={density} pessoas={pf.portfolio.pessoas}
                fechados={fechadosNaSemana}
                onToggleGrupo={alternarNaSemana}
                {...acoesDaLinha}
              />
            </div>
          ) : (
          <>
          <FaixaTriagem pf={pf} />

          {/* Quadro e Planilha ficam FORA da página do rol, que é contêiner de
              medida e prenderia a cópia do card arrastado. */}
          <div className="rol-pagina" data-so-barra={!emLista || undefined}>
            <BarraTarefas
              view={view} base={baseRows} autorId={autorId}
              pilula={pilula} onPilula={recorte ? setPilulaDoRecorte : setPilulaDaSessao}
              busca={search} onBusca={setSearch}
              pessoas={pessoasNoFiltro} opcoesPessoas={pessoaOptions} onPessoas={setPessoaFilter}
              frente={tipoFilter} frentes={frentes} onFrente={setTipoFilter}
              origem={origem} onOrigem={setOrigem}
              density={density} onDensity={setDensity}
              porLista={listGroupBy} onPorLista={setListGroupBy}
              porQuadro={groupBy} onPorQuadro={setGroupBy}
              contagem={contagem}
              recolher={emLista && grupos && !recortada
                ? { todosFechados, onAlternar: alternarTodos }
                : undefined}
              selecionando={selecaoAtiva} onSelecionar={alternarModoLote}
              onLimpar={limparFiltros}
            />
            {emLista && (
              <ListaTarefas
                rows={visibleRows} grupos={grupos} por={listGroupBy} density={density} pessoas={pf.portfolio.pessoas}
                sortKey={sortKey} sortDir={sortDir} onSort={handleSort}
                fechados={fechadosNaLista} onToggleGrupo={recortada ? undefined : handleToggleGrupo}
                busca={buscaAdiada} excesso={excesso} atrasadasNoTitulo={semDonoCritico > 0 ? 0 : atrasadas}
                verSemana={autorId ? { tem: id => pessoasNaSemana.some(p => p.id === id), abrir: irParaSemanaDe } : undefined}
                emptyMessage={emptyMessage} emptyHint={emptyHint}
                {...acoesDaLinha}
              />
            )}
          </div>

          {view === 'planilha' ? (
            <TarefasPlanilha
              linhas={linhasPlanilha}
              base={visibleRows}
              filtros={filtrosPlanilha}
              onFiltros={setFiltrosPlanilha}
              ordem={ordemPlanilha}
              onOrdem={setOrdemPlanilha}
              pessoas={pf.portfolio.pessoas}
              onSalvar={gravarJa}
              onAbrir={handleOpenEdit}
              onCriar={criarNaPlanilha}
              autorId={autorId}
              frentes={tipoOptions}
              contagem={contagem}
              emptyMessage={rows.length === 0 ? emptyMessage : linhasPlanilha.length === 0 ? 'Nenhuma tarefa com esses filtros' : undefined}
              emptyHint={visibleRows.length > 0 && linhasPlanilha.length === 0
                ? 'O filtro de alguma coluna esconde todas. Limpe pelo ▼ do cabeçalho.'
                : emptyHint}
            />
          ) : view === 'kanban' ? (
            <TarefasKanban
              rows={visibleRows}
              groupBy={groupBy}
              onMove={handleMove}
              onOpen={handleOpenEdit}
              onToggleConcluida={handleToggleConcluida}
              onAdd={handleAddRow}
              onDraggingChange={d => { draggingRef.current = d; }}
              pessoas={pf.portfolio.pessoas}
              opcoesDono={pessoaOptions}
              onStatus={handleStatus}
              onFila={handleFila}
              onDono={handleDono}
              todas={rows}
              excesso={excesso}
              recortada={recortada}
            />
          ) : null}
          </>
          )}
        </>
      )}

      {selecaoAtiva && (
        <BarraLote
          marcadas={marcadasNaTela.length}
          visiveis={idsVisiveis.length}
          onMarcarTodas={() => setMarcadas(new Set(idsVisiveis))}
          onDesmarcar={() => setMarcadas(new Set())}
          onSair={alternarModoLote}
          pessoas={pf.portfolio.pessoas.filter(p => p.ativo)}
          motivoAgora={motivoAgoraNoLote}
          onAplicar={acao => void aplicarLote(acao)}
          ocupado={loteOcupado}
          erro={loteErro}
          aviso={loteAviso}
        />
      )}

      {/* Avisos fixos na base: a recusa do servidor (alerta) vence o desfazer.
          Com um modal aberto, quem fala é o modal; selecionando, a barra. */}
      {!editingTask && !criando && !checkin && !selecaoAtiva && (error ? (
        <div className="undo-snackbar" data-alerta role="alert">
          <span>{error}</span>
          <button type="button" className="undo-snackbar-action" onClick={() => void tentarDeNovo()}>Tentar novamente</button>
          <button type="button" className="undo-snackbar-dismiss" onClick={clearError} aria-label="Fechar aviso">×</button>
        </div>
      ) : aviso && (
        <div className="undo-snackbar" role="status" aria-live="polite">
          <span className="undo-snackbar-texto">
            <span><strong>Concluída</strong> · {aviso.nome}</span>
            {aviso.efeito && <span className="undo-snackbar-efeito">{aviso.efeito}</span>}
          </span>
          <button type="button" className="undo-snackbar-action" onClick={desfazerConclusao}>Desfazer</button>
          <button type="button" className="undo-snackbar-dismiss" onClick={() => setAviso(null)} aria-label="Fechar aviso">×</button>
        </div>
      ))}

      {editingTask && (
        <TarefaEditModal
          key={editingTask.id}
          task={editingTask}
          taskId={editingTask.id}
          anexos={editingTask.anexos}
          saveStatus={saveStatus[editingTask.id]}
          onCommit={(patch, donoNome, version) => handleCommitEdit(editingTask.id, patch, donoNome, version)}
          version={editingTask.version}
          error={saveStatus[editingTask.id] === 'error' || saveStatus[editingTask.id] === 'conflict' ? error : null}
          onClose={handleCloseModal}
          onDelete={handleDeleteFromModal}
          onAddAnexo={file => addAttachment(editingTask.id, file)}
          onRemoveAnexo={anexoId => removeAttachment(editingTask.id, anexoId)}
          tipoOptions={tipoOptions}
          responsavelOptions={responsavelOptions}
          vinculo={editingRow?.vinculo ?? null}
          dono={editingRow?.dono ?? ''}
          onAbrirRisco={onAbrirRisco}
        />
      )}

      {criando && (
        <TarefaEditModal
          key="nova"
          criar
          task={criando.task}
          dono={criando.donoNome}
          onCommit={(patch, donoNome) => handleCriar(patch, donoNome)}
          onClose={() => setCriando(null)}
          tipoOptions={tipoOptions}
          responsavelOptions={responsavelOptions}
        />
      )}

      {checkin && (
        <CheckinPrazoModal
          key={checkin.donoId}
          pessoa={pf.portfolio.pessoas.find(p => p.id === checkin.donoId)?.nome ?? checkin.linhas[0]?.dono ?? ''}
          linhas={checkin.linhas}
          pessoas={pf.portfolio.pessoas.filter(p => p.ativo && p.id !== checkin.donoId)}
          onConcluir={id => gravarJa(id, { status: 'Concluída' })}
          onReplanejar={(id, prazo) => gravarJa(id, { prazo })}
          onPassar={(id, dono_id) => gravarJa(id, { dono_id })}
          erroDoServidor={error}
          onTerminar={() => registrarCheckin(checkin.donoId)}
          onClose={() => { setCheckin(null); clearError(); }}
        />
      )}

      {previaObs && (
        <ConverterObsModal
          previa={previaObs}
          onConfirmar={converterObservacoes}
          onClose={() => setPreviaObs(null)}
        />
      )}

      {escolhendoAgora != null && linhasDoAgora.length > 0 && (
        <EscolherAgoraModal
          key={escolhendoAgora}
          pessoa={pf.portfolio.pessoas.find(p => p.id === escolhendoAgora)?.nome ?? linhasDoAgora[0].dono}
          linhas={linhasDoAgora}
          onConfirmar={moverParaProximo}
          onClose={() => setEscolhendoAgora(null)}
        />
      )}
    </div>
    </SelecaoContext.Provider>
    </CheckinContext.Provider>
    </CriarEmLinhaContext.Provider>
    </EscolherAgoraContext.Provider>
    </SemAgoraContext.Provider>
  );
}
