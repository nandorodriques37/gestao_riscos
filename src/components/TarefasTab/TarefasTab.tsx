import { useSessionState } from '../../hooks/useSessionState';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Density, Pessoa, StoredRiskRecord, Task, TaskStatus, TaskSortKey } from '../../types';
import { TASK_STATUSES } from '../../types';
import type { UseTasks } from '../../hooks/useTasks';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { buildTaskRows, type EnrichedTaskRow } from '../../lib/taskRows';
import { chaveDoNome } from '../../lib/nomes';
import { SEM_DONO, agruparPorDono, grupoDaLinha, opcoesDeDono, pessoaDoAutor } from '../../lib/agrupamentoDono';
import { agruparListaPorFila, compararPorFila } from '../../lib/agrupamentoFila';
import { ehFila, type Fila } from '../../lib/filaTarefas';
import { normTaskStatus } from '../../lib/taskCalculations';
import { TAREFA_EM_BRANCO } from '../../lib/tarefaNova';
import { tituloDeTarefas } from '../../lib/tarefasTitulo';
import { downloadTasksCSV } from '../../lib/taskCsv';
import {
  KANBAN_GROUP_BYS, LIST_GROUP_BYS, TASK_VIEWS, readColWidths, readDensity, readEnumPref, readStatusFilter,
  writeDensity, writePref,
  type KanbanGroupBy, type ListGroupBy, type TaskView,
} from '../../lib/uiPrefs';
import { Kpi, KpiRow } from '../common/Kpi';
import { useConfirmacao } from '../common/Confirmacao';
import { plural } from '../../lib/portfolioLabels';
import { saudeTrabalho, semDonoEmRiscoCritico } from '../../lib/portfolioMetrics';
import { computeScore } from '../../lib/calculations';
import { julgar } from '../../lib/portfolioUi';
import { TarefasFilterBar } from './TarefasFilterBar';
import { FaixaTriagem } from '../TriagemTab/FaixaTriagem';
import { TarefasTable } from './TarefasTable';
import { TarefasKanban } from './TarefasKanban';
import { TarefaEditModal } from './TarefaEditModal';

const POLL_INTERVAL = 15000;
const COL_WIDTHS_KEY = 'riskMatrix.tasks.colWidths.v1';
const STATUS_FILTER_KEY = 'riskMatrix.tasks.statusFilter.v1';
const VIEW_KEY = 'riskMatrix.tasks.view.v1';
const GROUP_BY_KEY = 'riskMatrix.tasks.groupBy.v1';
// v2: o padrão da Lista passou a ser agrupar por fila. Chave nova para quem
// tinha "Sem grupo" gravado não herdar um padrão que nunca escolheu.
const LIST_GROUP_BY_KEY = 'riskMatrix.tasks.listGroupBy.v2';
// Chave própria, não a do Registro: as duas tabelas são lidas em rituais
// diferentes e quem quer a de riscos apertada nem sempre quer esta.
const DENSITY_KEY = 'riskMatrix.tasks.density.v1';
const COL_WIDTHS_SAVE_DELAY = 300;
const VINCULO_KEY = 'riskMatrix.tasks.vinculo.v1';

/**
 * Recorte por origem do trabalho. O quadro passou a mostrar tarefa livre e
 * mitigação de risco na mesma lista — são a mesma coisa, distinguidas por
 * `risco_id` —, e são rituais diferentes: acompanhamento do time de um lado,
 * prestação de contas de risco do outro. O filtro é o que faz uma lista só
 * servir aos dois.
 */
export type FiltroVinculo = 'todas' | 'risco' | 'livres';
const FILTROS_VINCULO: readonly FiltroVinculo[] = ['todas', 'risco', 'livres'];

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
}

export function TarefasTab({ records, pf, tarefas, selecionada, onSelecionar, idsDoRecorte, autor = '' }: TarefasTabProps) {
  const {
    tasks, loading, error,
    hasPendingWrites, saveStatus, updateTaskById, saveTask, addTask, deleteTaskById,
    addAttachment, removeAttachment,
    refresh, flushPending, clearError,
  } = tarefas;

  const editingId = selecionada;
  const setEditingId = onSelecionar;
  const [search, setSearch] = useSessionState('tarefas.busca', '');
  // Seleção múltipla de status persistida entre sessões; array vazio = todos.
  const [statusFilter, setStatusFilter] = useState<TaskStatus[]>(() => readStatusFilter(STATUS_FILTER_KEY, TASK_STATUSES));
  const [tipoFilter, setTipoFilter] = useSessionState('tarefas.tipo', 'Todos');
  // Lista vazia = todas as pessoas. Sessão, como busca e tipo: a URL guarda só
  // destino e seleção.
  const [pessoaFilter, setPessoaFilter] = useSessionState<string[]>('tarefas.pessoas', []);
  const [vinculoFilter, setVinculoFilter] = useState<FiltroVinculo>(
    () => readEnumPref(VINCULO_KEY, FILTROS_VINCULO, 'todas'),
  );
  // Padrão: a ordem de trabalho (faixa, depois sinais, depois prazo).
  const [sortKey, setSortKey] = useState<TaskSortKey>('fila');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [colWidths, setColWidths] = useState(() => readColWidths(COL_WIDTHS_KEY));
  const [density, setDensity] = useState<Density>(() => readDensity(DENSITY_KEY));
  const [view, setView] = useState<TaskView>(() => readEnumPref(VIEW_KEY, TASK_VIEWS, 'lista'));
  const [groupBy, setGroupBy] = useState<KanbanGroupBy>(
    () => readEnumPref(GROUP_BY_KEY, KANBAN_GROUP_BYS, 'fila'),
  );
  const [listGroupBy, setListGroupBy] = useState<ListGroupBy>(
    () => readEnumPref(LIST_GROUP_BY_KEY, LIST_GROUP_BYS, 'fila'),
  );
  // Recolher é o que se faz para ler outra pessoa; dura a sessão, como os filtros.
  const [gruposFechados, setGruposFechados] = useSessionState<string[]>('tarefas.gruposFechados', []);
  // Rascunho de tarefa nova: o modal abre em branco e só cria a linha ao confirmar.
  const [criando, setCriando] = useState(false);
  // Ref, não estado: só o efeito de polling lê isso, e re-renderizar o quadro no
  // meio de um arraste embaralharia os cards por baixo do cursor.
  const draggingRef = useRef(false);

  // O drag de resize atualiza colWidths a cada mousemove; grava com debounce
  // para não escrever no localStorage dezenas de vezes por segundo.
  useEffect(() => {
    const timer = setTimeout(() => writePref(COL_WIDTHS_KEY, colWidths), COL_WIDTHS_SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [colWidths]);

  useEffect(() => { writePref(STATUS_FILTER_KEY, statusFilter); }, [statusFilter]);
  useEffect(() => { writePref(VIEW_KEY, view); }, [view]);
  useEffect(() => { writePref(GROUP_BY_KEY, groupBy); }, [groupBy]);
  useEffect(() => { writePref(LIST_GROUP_BY_KEY, listGroupBy); }, [listGroupBy]);
  useEffect(() => { writePref(VINCULO_KEY, vinculoFilter); }, [vinculoFilter]);
  useEffect(() => { writeDensity(DENSITY_KEY, density); }, [density]);

  useEffect(() => {
    // Um refresh no meio do arraste reordenaria `tasks` e invalidaria os índices
    // que os cards carregam — por isso o polling espera o drop.
    const canSync = () => !document.hidden && editingId == null && !criando && !hasPendingWrites() && !draggingRef.current;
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

  const vinculadas = useMemo(() => rows.filter(r => r.vinculo != null).length, [rows]);
  const [confirmar, dialogoConfirmacao] = useConfirmacao();
  const atrasadas = useMemo(() => rows.filter(r => r.atrasada).length, [rows]);

  const tipoOptions = useMemo(() => [...new Set(tasks.map(t => t.tipo).filter(Boolean))], [tasks]);
  // A lista de sugestão passa a ser o cadastro de pessoas, não os nomes que
  // por acaso já aparecem no quadro: é assim que se para de criar ficha nova
  // por diferença de grafia.
  const responsavelOptions = useMemo(
    () => pf.portfolio.pessoas.map(p => p.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [pf.portfolio.pessoas],
  );

  const pessoaOptions = useMemo(() => opcoesDeDono(rows, pf.portfolio.pessoas), [rows, pf.portfolio.pessoas]);
  const autorId = useMemo(() => pessoaDoAutor(autor, pf.portfolio.pessoas)?.id ?? null, [autor, pf.portfolio.pessoas]);
  // Ficha mesclada ou excluída sai do recorte: filtrar por ela esvaziaria a
  // tela sem nada à vista que explique.
  const pessoasNoFiltro = useMemo(() => {
    const ids = new Set(pessoaOptions.map(o => o.id));
    return pessoaFilter.filter(id => ids.has(id));
  }, [pessoaFilter, pessoaOptions]);

  const total = tasks.length;
  const aFazer = useMemo(() => rows.filter(r => r.normSt === 'A fazer').length, [rows]);
  const emAndamento = useMemo(() => rows.filter(r => r.normSt === 'Em andamento').length, [rows]);
  const concluidas = useMemo(() => rows.filter(r => r.normSt === 'Concluída').length, [rows]);
  const abertasDeRisco = useMemo(
    () => rows.filter(r => r.vinculo != null && r.normSt !== 'Concluída' && r.normSt !== 'Cancelada').length,
    [rows],
  );
  // Sem dono, sem prazo, deRisco e livres saem da mesma conta do Painel: o
  // título não pode contar uma coisa que o Painel chama de outra.
  const saude = useMemo(() => saudeTrabalho(tasks), [tasks]);
  const semDonoCritico = useMemo(() => {
    const scorePorId = new Map(records.map(r => [r.id, computeScore(r)]));
    return semDonoEmRiscoCritico(tasks, id => scorePorId.get(id) ?? null);
  }, [tasks, records]);
  const titulo = tituloDeTarefas({
    total, atrasadas, semDono: saude.semDono, semDonoEmRiscoCritico: semDonoCritico,
  });

  const visibleRows = useMemo(() => {
    const q = search.toLowerCase().trim();
    const pessoas = pessoasNoFiltro.length > 0 ? new Set(pessoasNoFiltro) : null;
    let result = rows.filter(row => {
      if (idsDoRecorte) return idsDoRecorte.has(row.task.id);
      if (statusFilter.length > 0 && !statusFilter.includes(row.normSt as TaskStatus)) return false;
      if (tipoFilter !== 'Todos' && row.task.tipo !== tipoFilter) return false;
      if (vinculoFilter === 'risco' && row.vinculo == null) return false;
      if (vinculoFilter === 'livres' && row.vinculo != null) return false;
      if (pessoas && !pessoas.has(grupoDaLinha(row))) return false;
      if (!q) return true;
      // O nome do risco entra na busca: procurar pelo risco é como se chega à
      // mitigação, e era o caminho que existia antes de as duas listas virarem
      // uma.
      const hay = [
        row.task.tipo, row.task.tarefa, row.task.detalhes, row.dono, row.task.obs,
        row.vinculo?.risco ?? '', row.vinculo?.iniciativa ?? '',
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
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
  }, [rows, idsDoRecorte, search, statusFilter, tipoFilter, vinculoFilter, pessoasNoFiltro, sortKey, sortDir]);

  // Agrupar é só apresentação: os grupos saem das linhas que já passaram pela
  // busca, pelos filtros e pela ordenação — e o CSV continua sendo visibleRows.
  const grupos = useMemo(() => {
    // As vagas do Agora são contadas no quadro TODO (`rows`), não na tela: com
    // o filtro de status em "A fazer" o Agora de quem está em andamento
    // pareceria vazio.
    if (listGroupBy === 'responsavel') return agruparPorDono(visibleRows, pf.portfolio.pessoas, rows);
    // Quem ordenou por prazo pediu aquela ordem dentro de cada faixa.
    if (listGroupBy === 'fila') return agruparListaPorFila(visibleRows, { ordenar: sortKey === 'fila' || sortKey == null });
    return null;
  }, [listGroupBy, visibleRows, rows, pf.portfolio.pessoas, sortKey]);

  function handleToggleGrupo(id: string) {
    setGruposFechados(prev => (prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]));
  }

  function handleSort(key: NonNullable<TaskSortKey>) {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    // Fila: Agora primeiro. Prazo: o que vence antes vem antes.
    setSortDir('asc');
  }

  function handleColWidthChange(id: string, width: number) {
    setColWidths(prev => ({ ...prev, [id]: width }));
  }

  function handleToggleStatus(status: TaskStatus) {
    setStatusFilter(prev => (prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]));
  }

  function handleOpenEdit(idx: number) {
    const t = tasks[idx];
    if (t) setEditingId(t.id);
  }

  // Conclusão em um clique na própria linha: alterna Concluída ⇄ A fazer e
  // grava na hora (mesmo caminho do modal), sem abrir os detalhes.
  function handleToggleConcluida(idx: number) {
    const t = tasks[idx];
    if (!t) return;
    const status: TaskStatus = normTaskStatus(t.status) === 'Concluída' ? 'A fazer' : 'Concluída';
    updateTaskById(t.id, { status });
    void flushPending();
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
    clearError();
    return saveTask(t.id, { fila });
  }

  /** "Declarar dono" na própria linha — mesma gravação imediata, mesma recusa. */
  async function handleDono(idx: number, pessoaId: string): Promise<boolean> {
    const t = tasks[idx];
    if (!t) return false;
    clearError();
    return saveTask(t.id, { dono_id: pessoaId });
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

  async function handleDeleteRow(idx: number) {
    const t = tasks[idx];
    if (!t) return;
    if (!(await confirmarExclusao(idx))) return;
    if (editingId === t.id) setEditingId(null);
    await deleteTaskById(t.id);
  }

  // Abre o modal com RASCUNHO. A linha só nasce no banco em `handleCriar`,
  // quando a pessoa confirma: criar antes deixava uma tarefa vazia para trás
  // cada vez que o modal era fechado sem preencher.
  function handleAddRow() {
    setEditingId(null);
    setCriando(true);
  }

  async function handleCriar(patch: Partial<Task>, donoNome?: string): Promise<boolean> {
    const dono_id = donoNome ? await resolverDono(donoNome) : null;
    // Erro do servidor (422 incluído) sobe como exceção: o modal mostra a
    // mensagem e mantém o rascunho.
    await addTask({ ...TAREFA_EM_BRANCO, ...patch, dono_id });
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

  const editingTask = editingId != null ? tasks.find(t => t.id === editingId) ?? null : null;
  const editingRow = editingId != null ? rows.find(r => r.task.id === editingId) ?? null : null;
  const showLoading = loading && tasks.length === 0;

  const emptyMessage = rows.length === 0
    ? 'Nenhuma tarefa cadastrada'
    : visibleRows.length === 0
      ? 'Nenhuma tarefa com esses filtros'
      : undefined;
  const emptyHint = rows.length === 0
    ? 'Tarefa livre e mitigação de risco moram aqui. Use "+ Adicionar tarefa" para começar.'
    : `A busca e os recortes não encontram nada entre as ${plural(rows.length, 'tarefa', 'tarefas')}. Limpe um deles para ver o resto.`;

  return (
    <div className="tab-page">
      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button onClick={() => { clearError(); void refresh(); }}>Tentar novamente</button>
          <button className="error-banner-dismiss" onClick={clearError}>×</button>
        </div>
      )}

      {showLoading ? (
        <div className="app-loading">Carregando tarefas…</div>
      ) : (
        <>
          <div className="page-bar">
            <div>
              <div className="page-title">
                {titulo.destaque ? <em>{titulo.texto}</em> : titulo.texto}
              </div>
              <div className="page-subtitle">
                {plural(aFazer + emAndamento, 'tarefa aberta', 'tarefas abertas')} · {abertasDeRisco} de risco e {aFazer + emAndamento - abertasDeRisco} livres · prioridade pela fila: Agora, Próximo, Depois
              </div>
            </div>
            <div className="actions-row">
              <button className="btn btn-ghost" onClick={() => downloadTasksCSV(visibleRows)}>↓ Exportar CSV</button>
              <button className="btn btn-navy" onClick={handleAddRow}>+ Adicionar tarefa</button>
            </div>
          </div>

          <FaixaTriagem pf={pf} />

          {/* Quatro números, não sete: "abertas" carrega a divisão entre risco e
              livres na linha de baixo, e ninguém rola duas fileiras de KPI antes
              de ver uma tarefa. */}
          <KpiRow colunas={4}>
            <Kpi
              label="Abertas"
              valor={aFazer + emAndamento}
              sub={`${abertasDeRisco} de risco · ${aFazer + emAndamento - abertasDeRisco} livres — ${concluidas} concluídas de ${total}`}
              acento="brand"
            />
            <Kpi
              label="Atrasadas" valor={atrasadas} sub="prazo vencido, ainda abertas"
              acento={atrasadas > 0 ? 'critico' : 'baixo'}
              {...(atrasadas > 0 ? julgar('risco', 'Atrasadas') : {})}
            />
            <Kpi
              label="Sem dono" valor={saude.semDono}
              sub={`${semDonoCritico} mitigam risco crítico`}
              acento={saude.semDono > 0 ? 'critico' : 'baixo'}
              {...(saude.semDono > 0 ? julgar('risco', 'Sem dono') : {})}
            />
            <Kpi
              label="Sem prazo" valor={saude.semPrazo}
              sub="abertas sem data combinada"
              acento={saude.semPrazo > 0 ? 'medio' : 'baixo'}
              {...(saude.semPrazo > 0 ? julgar('atencao', 'Sem data') : {})}
            />
          </KpiRow>

          {dialogoConfirmacao}

          <TarefasFilterBar
            search={search}
            onSearchChange={setSearch}
            statusFilter={statusFilter}
            onToggleStatus={handleToggleStatus}
            onClearStatus={() => setStatusFilter([])}
            tipoFilter={tipoFilter}
            onTipoFilterChange={setTipoFilter}
            tipoOptions={tipoOptions}
            view={view}
            onViewChange={setView}
            groupBy={groupBy}
            onGroupByChange={setGroupBy}
            visibleCount={visibleRows.length}
            totalCount={rows.length}
            vinculoFilter={vinculoFilter}
            onVinculoFilterChange={setVinculoFilter}
            vinculadasCount={vinculadas}
            density={density}
            onDensityChange={setDensity}
            pessoaOptions={pessoaOptions}
            pessoaFilter={pessoasNoFiltro}
            onPessoaFilterChange={setPessoaFilter}
            autorId={autorId}
            listGroupBy={listGroupBy}
            onListGroupByChange={setListGroupBy}
            grupos={grupos}
            gruposFechados={gruposFechados}
            onGruposFechadosChange={setGruposFechados}
          />

          {view === 'kanban' ? (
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
            />
          ) : (
            <TarefasTable
              rows={visibleRows}
              colWidths={colWidths}
              onColWidthChange={handleColWidthChange}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={handleSort}
              onOpenEdit={handleOpenEdit}
              onToggleConcluida={handleToggleConcluida}
              onDeleteRow={handleDeleteRow}
              emptyMessage={emptyMessage}
              emptyHint={emptyHint}
              density={density}
              grupos={grupos}
              porResponsavel={listGroupBy === 'responsavel'}
              fechados={gruposFechados}
              onToggleGrupo={handleToggleGrupo}
              onFila={handleFila}
              onDono={handleDono}
              pessoas={pf.portfolio.pessoas}
            />
          )}
        </>
      )}

      {editingTask && (
        <TarefaEditModal
          key={editingTask.id}
          task={editingTask}
          taskId={editingTask.id}
          anexos={editingTask.anexos}
          saveStatus={saveStatus[editingTask.id]}
          onCommit={(patch, donoNome, version) => handleCommitEdit(editingTask.id, patch, donoNome, version)}
          version={editingTask.version} error={error || pf.error}
          onClose={handleCloseModal}
          onDelete={handleDeleteFromModal}
          onAddAnexo={file => addAttachment(editingTask.id, file)}
          onRemoveAnexo={anexoId => removeAttachment(editingTask.id, anexoId)}
          tipoOptions={tipoOptions}
          responsavelOptions={responsavelOptions}
          vinculo={editingRow?.vinculo ?? null}
          dono={editingRow?.dono ?? ''}
        />
      )}

      {criando && (
        <TarefaEditModal
          key="nova"
          criar
          task={TAREFA_EM_BRANCO}
          onCommit={(patch, donoNome) => handleCriar(patch, donoNome)}
          error={pf.error}
          onClose={() => setCriando(false)}
          tipoOptions={tipoOptions}
          responsavelOptions={responsavelOptions}
        />
      )}
    </div>
  );
}
