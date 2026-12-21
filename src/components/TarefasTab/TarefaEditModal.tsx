import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Task, TaskAttachment } from '../../types';
import type { VinculoDaLinha } from '../../lib/taskRows';
import type { TaskSaveStatus } from '../../hooks/useTasks';
import { FILAS, LIMITE_AGORA } from '../../lib/filaTarefas';
import { ROTULO_FILA } from '../../lib/filaRotulos';
import { temErros, validarNovaTarefa, type ErrosDaNovaTarefa } from '../../lib/tarefaNova';
import { AnexosEditor } from './AnexosEditor';
import { useBloqueioDeRolagem } from '../../hooks/useBloqueioDeRolagem';

import { useDraftGuard } from '../../hooks/useDraftGuard';
import { useConfirmacao } from '../common/Confirmacao';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const SAVE_STATUS_TEXT: Record<TaskSaveStatus, string> = {
  saving: 'Salvando…',
  saved: 'Alterações salvas',
  error: 'Não foi salvo — o motivo está no formulário',
  conflict: 'Alterado por outra pessoa — dados atualizados',
};

interface TarefaEditModalProps {
  task: Task;
  /**
   * Criação por rascunho: o modal abre com a tarefa em branco e SÓ cria a linha
   * no banco ao confirmar. Título, dono e prazo são obrigatórios (rotina e
   * mitigação, que nascem em outro lugar, ficam isentas). Sem `taskId` — a
   * imagem só pode ser anexada a uma tarefa que já existe.
   */
  criar?: boolean;
  /** Id da tarefa no banco — os anexos são gravados por endpoint próprio. */
  taskId?: string;
  version?: number;
  /**
   * Erro de gravação DESTA tarefa. Quem abre o modal não repassa o erro geral
   * da aba: a recusa antiga de outra linha aparecia aqui, com "Recarregar
   * versão atual", que não tinha nada a recarregar.
   */
  error?: string | null;
  anexos?: TaskAttachment[];
  saveStatus?: TaskSaveStatus;
  /**
   * Grava o rascunho. O nome do dono vai JUNTO, e não por uma chamada própria:
   * duas gravações na mesma ação viram dois PATCH com a mesma versão esperada,
   * e o segundo volta 409 — o dono se perdia calado ao salvar campo e
   * responsável de uma vez.
   */
  onCommit: (patch: Partial<Task>, donoNome?: string, version?: number) => Promise<boolean>;
  onClose: () => void;
  onDelete?: () => void;
  onAddAnexo?: (file: File) => Promise<void>;
  onRemoveAnexo?: (anexoId: string) => Promise<void>;
  tipoOptions: string[];
  responsavelOptions: string[];
  /** Preenchido quando esta linha é mitigação de um risco. */
  vinculo?: VinculoDaLinha | null;
  /** Nome de quem responde hoje — vem da pessoa vinculada. */
  dono?: string;
  /** Mitigação: leva ao risco que ela segura (o modal fecha pelo guard de sempre). */
  onAbrirRisco?: (riscoId: string) => void;
}

const STATUS_SELECT_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'A fazer' },
  { value: 'Em andamento', label: 'Em andamento' },
  { value: 'Concluída', label: 'Concluída' },
  // Entrou com a unificação: a mitigação sempre teve esse estado.
  { value: 'Cancelada', label: 'Cancelada' },
];

export function TarefaEditModal({
  task, criar = false, taskId, version, error, anexos, saveStatus, onCommit, onClose, onDelete,
  onAddAnexo, onRemoveAnexo, tipoOptions, responsavelOptions,
  vinculo = null, dono = '', onAbrirRisco,
}: TarefaEditModalProps) {
  const mitigacao = vinculo != null;
  const tituloModal = criar ? 'Nova tarefa' : mitigacao ? 'Mitigação' : 'Editar tarefa';
  // No celular o cartão é folha colada na base; sem a trava, chegar ao fim da
  // rolagem dele passa o gesto para a página de trás.
  useBloqueioDeRolagem();

  // Rascunho local: digitar altera só este estado (instantâneo, sem re-render
  // global, sem rede). A gravação acontece por ação explícita — ver commit().
  const [draft, setDraft] = useState<Task>(task);
  const [donoNome, setDonoNome] = useState(dono);
  const [baseTask, setBaseTask] = useState(task);
  const [baseDono, setBaseDono] = useState(dono);
  const [baseVersion, setBaseVersion] = useState(version);
  const [salvando, setSalvando] = useState(false);
  const busy = useRef(false);
  const [falha, setFalha] = useState('');
  const [dirty, setDirty] = useState(false);
  const [erros, setErros] = useState<ErrosDaNovaTarefa>({});
  // A recusa que é sobre a fila (o Agora cheio, 422) mora junto do campo Fila:
  // "Recarregar versão atual" não resolve limite de vagas.
  const [filaRecusada, setFilaRecusada] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  // "Criar e adicionar outra": quantas saíram deste modal, para o subtítulo
  // confirmar que a anterior foi criada antes de o campo ficar vazio de novo.
  const [criadas, setCriadas] = useState(0);

  function setField(patch: Partial<Task>) {
    setDraft(d => ({ ...d, ...patch }));
    setDirty(true);
    // O aviso do campo some quando a pessoa mexe nele.
    setErros(e => {
      const resto = { ...e };
      if ('tarefa' in patch) delete resto.tarefa;
      if ('prazo' in patch) delete resto.prazo;
      return resto;
    });
    if ('fila' in patch) setFilaRecusada(false);
  }

  async function commit(): Promise<boolean> {
    if (busy.current) return false;
    if (!dirty && !criar) return true;
    if (criar) {
      const achados = validarNovaTarefa(draft, donoNome);
      setErros(achados);
      if (temErros(achados)) {
        setFalha('');
        // Leva o foco ao primeiro campo com problema: sem isso, quem usa
        // teclado ou leitor de tela não sabe que o botão não fez nada.
        const primeiro = achados.tarefa ? 'campo-tarefa' : achados.dono ? 'campo-dono' : 'campo-prazo';
        cardRef.current?.querySelector<HTMLElement>(`#${primeiro}`)?.focus();
        return false;
      }
    }
    busy.current = true; setSalvando(true); setFalha(''); setFilaRecusada(false);
    // Pediu o Agora (agora, ou ao criar já nele)? Uma recusa é sobre isso.
    const pediuAgora = draft.fila === 'agora' && (criar || baseTask.fila !== 'agora');
    try {
      const patch: Partial<Task> = {};
      (Object.keys(draft) as (keyof Task)[]).forEach(key => {
        if (key === 'dono_id') return;
        if (draft[key] !== baseTask[key]) (patch as Record<string, unknown>)[key] = draft[key];
      });
      const mudouDono = donoNome.trim() !== baseDono.trim();
      const ok = await onCommit(patch, mudouDono ? donoNome.trim() : undefined, baseVersion);
      if (!ok) { setFalha('Não foi possível salvar. Seu rascunho foi mantido.'); setFilaRecusada(pediuAgora); return false; }
      setBaseTask(draft); setBaseDono(donoNome); setBaseVersion(v => (v ?? 0) + 1); setDirty(false); return true;
    } catch (err) {
      setFalha(err instanceof Error ? err.message : 'Falha ao salvar.');
      setFilaRecusada(pediuAgora);
      return false;
    }
    finally { busy.current = false; setSalvando(false); }
  }
  /**
   * Cria e recomeça com o mesmo tipo, dono, fila e prazo — é o lote de quem
   * anota três tarefas da mesma reunião. Só os textos voltam vazios.
   */
  async function criarEOutra() {
    if (!(await commit())) return;
    setCriadas(n => n + 1);
    setDraft(d => ({ ...task, tipo: d.tipo, fila: d.fila, prazo: d.prazo, status: d.status }));
    // A base volta ao rascunho de partida: o próximo patch é medido contra
    // ele, senão o que ficou igual à tarefa recém-criada (tipo, fila, prazo,
    // dono) não iria no envio e a segunda nasceria sem isso.
    setBaseTask(task); setBaseDono(dono);
    setDirty(false);
    cardRef.current?.querySelector<HTMLElement>('#campo-tarefa')?.focus();
  }

  const [requestClose, dialogoDescarte] = useDraftGuard(dirty, salvando, onClose);
  const [confirmarRecarga, dialogoRecarregar] = useConfirmacao();
  async function recarregar() {
    if (dirty && !(await confirmarRecarga({
      titulo: 'Recarregar a versão atual?',
      consequencia: 'Seu rascunho será descartado e substituído pela versão salva por outra pessoa.',
      rotuloConfirmar: 'Descartar e recarregar',
      rotuloManter: 'Continuar editando',
    }))) return;
    setErros({}); setDraft(task); setBaseTask(task); setDonoNome(dono); setBaseDono(dono); setBaseVersion(version); setDirty(false); setFalha('');
  }

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // Foco no que se edita, não no × (primeiro focável do cartão).
    const alvo = cardRef.current?.querySelector<HTMLElement>('#campo-tarefa')
      ?? cardRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    alvo?.focus();
    return () => previouslyFocused?.focus?.();
  }, []);

  // Retém o foco dentro do modal (Tab/Shift+Tab cíclicos) e fecha no Esc,
  // gravando o rascunho antes de sair.
  function handleTrapKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); return; }
    if (e.key !== 'Tab' || !cardRef.current) return;
    const items = Array.from(cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter(el => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // Fora da árvore da aba: `position: fixed` mede a viewport, mas qualquer
  // `transform`/`filter`/`contain` num ancestral o faz medir aquele ancestral —
  // e o diálogo nasce deslocado e cortado. Foi o que a animação de entrada de
  // `.tab-page` causava (a nota está em `styles/layout.css`). A causa foi
  // removida lá; o portal impede que a próxima propriedade de pintura que
  // alguém acrescentar a um contêiner de página reabra o mesmo buraco calado.
  return createPortal((
    <>
    <div className="modal-overlay" onClick={requestClose}>
      <div
        ref={cardRef}
        className="modal-card modal-card--tarefa"
        role="dialog"
        aria-modal="true"
        aria-label={tituloModal}
        onClick={e => e.stopPropagation()}
        onKeyDown={handleTrapKeyDown}
      >
        <div className="modal-header">
          <div>
            <div className="modal-title">{tituloModal}</div>
            <div className={`modal-subtitle${saveStatus ? ` modal-subtitle-${saveStatus}` : ''}`} role="status" aria-live="polite">
              {criar
                ? criadas > 0
                  ? `${criadas === 1 ? '1 tarefa criada' : `${criadas} tarefas criadas`} — escreva a próxima`
                  : 'Rascunho — a tarefa só é criada quando você confirmar'
                : saveStatus
                  ? SAVE_STATUS_TEXT[saveStatus]
                  : dirty ? 'Alterações não salvas' : 'Sem alterações pendentes'}
            </div>
          </div>
          <button className="modal-close" onClick={requestClose} aria-label="Fechar">×</button>
        </div>

        <div className="modal-body">
          {/* Só o conflito (outra pessoa gravou antes) oferece recarregar. A
              recusa da fila aparece junto do campo Fila. */}
          {(error || falha) && !filaRecusada && (
            <div className="form-aviso" role="alert">
              {error || falha}
              {saveStatus === 'conflict' && (
                <button className="btn btn-ghost" onClick={() => { void recarregar(); }} disabled={salvando}>Recarregar versão atual</button>
              )}
            </div>
          )}
          <fieldset className="modal-fields" disabled={salvando}>
          <datalist id="dl-tipo">{tipoOptions.map(o => <option key={o} value={o} />)}</datalist>
          <datalist id="dl-responsavel-tarefa">{responsavelOptions.map(o => <option key={o} value={o} />)}</datalist>

          {/* Ordem do que mais se edita: o título, a faixa de estado (status,
              fila, dono, prazo) a zero rolagem, os textos e, por último, as
              imagens. */}
          {vinculo && (
            <div className="modal-vinculo" data-tier={vinculo.tier}>
              <span className="modal-vinculo-rotulo">
                {vinculo.rotina ? 'Controle contínuo do risco' : 'Mitiga o risco'}
              </span>
              <span className="modal-vinculo-nome">
                {vinculo.risco || (vinculo.orfa ? 'risco excluído' : '…')}
              </span>
              {vinculo.iniciativa && (
                <span className="modal-vinculo-ini">
                  executada na iniciativa <strong>{vinculo.iniciativa}</strong>
                </span>
              )}
              {onAbrirRisco && !vinculo.orfa && (
                <button type="button" className="modal-vinculo-abrir" onClick={() => onAbrirRisco(vinculo.riscoId)}>
                  Abrir o risco →
                </button>
              )}
            </div>
          )}

          <div className="modal-bloco">
            <label className="modal-field-label" htmlFor="campo-tarefa">Tarefa</label>
            <textarea
              id="campo-tarefa" className="modal-textarea modal-textarea--titulo" rows={2} value={draft.tarefa}
              aria-invalid={erros.tarefa ? true : undefined}
              aria-describedby={erros.tarefa ? 'erro-tarefa' : undefined}
              onChange={e => setField({ tarefa: e.target.value })}
            />
            {erros.tarefa && <div id="erro-tarefa" className="campo-erro" role="alert">{erros.tarefa}</div>}
          </div>

          <div className="modal-estado" role="group" aria-label="Estado da tarefa">
            <div>
              <label className="modal-field-label" htmlFor="campo-status">Status</label>
              <select id="campo-status" className="modal-input" value={draft.status} onChange={e => setField({ status: e.target.value })}>
                {STATUS_SELECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div>
              <label className="modal-field-label" htmlFor="campo-fila">Fila</label>
              <select
                id="campo-fila" className="modal-input" value={draft.fila}
                aria-invalid={filaRecusada ? true : undefined}
                aria-describedby={filaRecusada ? 'erro-fila' : 'dica-fila'}
                onChange={e => setField({ fila: e.target.value as Task['fila'] })}
              >
                {FILAS.map(f => <option key={f} value={f}>{ROTULO_FILA[f]}</option>)}
              </select>
            </div>
            <div>
              <label className="modal-field-label" htmlFor="campo-dono">Responsável</label>
              {/* Nome que vira pessoa: casa com uma ficha existente ou
                  cadastra uma nova ao salvar. */}
              <input
                id="campo-dono"
                className="modal-input"
                list="dl-responsavel-tarefa"
                value={donoNome}
                placeholder="Quem"
                aria-invalid={erros.dono ? true : undefined}
                aria-describedby={erros.dono ? 'erro-dono' : undefined}
                onChange={e => { setDonoNome(e.target.value); setDirty(true); setErros(x => ({ ...x, dono: undefined })); }}
              />
            </div>
            <div>
              <label className="modal-field-label" htmlFor="campo-prazo">Prazo</label>
              <input
                id="campo-prazo"
                type="date"
                aria-invalid={erros.prazo ? true : undefined}
                aria-describedby={erros.prazo ? 'erro-prazo' : undefined}
                className="modal-input"
                value={draft.prazo ?? ''}
                onChange={e => setField({ prazo: e.target.value || null })}
                disabled={!!vinculo?.rotina}
                title={vinculo?.rotina ? 'Controle contínuo não tem prazo' : undefined}
              />
            </div>
            {/* Avisos da faixa numa linha só, embaixo dela: dentro de cada
                coluna eles desalinhavam os quatro campos. */}
            <div className="modal-estado-avisos">
              {filaRecusada ? (
                <div id="erro-fila" className="campo-erro" role="alert">{error || falha}</div>
              ) : (
                <div id="dica-fila" className="modal-field-hint">
                  No máximo {LIMITE_AGORA} no Agora por pessoa, e só com dono.
                  {vinculo?.rotina && ' Controle contínuo não tem prazo.'}
                </div>
              )}
              {erros.dono && <div id="erro-dono" className="campo-erro" role="alert">{erros.dono}</div>}
              {erros.prazo && <div id="erro-prazo" className="campo-erro" role="alert">{erros.prazo}</div>}
            </div>
          </div>

          <div className="modal-grid-3">
            <div>
              <label className="modal-field-label" htmlFor="campo-tipo">Tipo</label>
              <input id="campo-tipo" className="modal-input" list="dl-tipo" value={draft.tipo} onChange={e => setField({ tipo: e.target.value })} />
            </div>
            <div>
              <label className="modal-field-label" htmlFor="campo-aguarda">Quem aguarda</label>
              <input
                id="campo-aguarda" className="modal-input" value={draft.quem_aguarda ?? ''}
                placeholder="Ex.: Graziela, Comercial"
                onChange={e => setField({ quem_aguarda: e.target.value })}
              />
            </div>
            <div>
              <label className="modal-field-label" htmlFor="campo-origem">Origem</label>
              <input
                id="campo-origem" className="modal-input" value={draft.origem ?? ''}
                placeholder="Ex.: Reunião S&OP 16/12"
                onChange={e => setField({ origem: e.target.value })}
              />
            </div>
          </div>
          <div className="modal-bloco">
            <label className="modal-field-label" htmlFor="campo-detalhes">Detalhes</label>
            <textarea id="campo-detalhes" className="modal-textarea" rows={3} value={draft.detalhes} onChange={e => setField({ detalhes: e.target.value })} />
          </div>
          <div className="modal-bloco">
            <label className="modal-field-label" htmlFor="campo-obs">Observações</label>
            <textarea id="campo-obs" className="modal-textarea" rows={2} value={draft.obs} onChange={e => setField({ obs: e.target.value })} />
          </div>

          {/* Imagem sobe na hora, não no "Salvar" — e precisa de uma tarefa que
              já exista. Fica por último: é o que menos se edita. */}
          {!criar && taskId && onAddAnexo && onRemoveAnexo && (
            <div>
              <div className="modal-section-title">Imagens anexadas</div>
              <AnexosEditor
                taskId={taskId}
                anexos={anexos ?? []}
                onAdd={onAddAnexo}
                onRemove={onRemoveAnexo}
              />
            </div>
          )}
          </fieldset>
        </div>

        <div className="modal-footer">
          {!criar && (
            <button className="modal-btn-delete" disabled={salvando} onClick={onDelete}>
              {mitigacao ? 'Excluir mitigação' : 'Excluir tarefa'}
            </button>
          )}
          <div className="modal-footer-actions" data-criar={criar || undefined}>
            <button className="btn btn-ghost" onClick={requestClose}>Cancelar</button>
            {criar ? (
              <>
                <button className="btn btn-ghost" disabled={salvando} onClick={() => { void criarEOutra(); }}>
                  Criar e adicionar outra
                </button>
                <button className="modal-btn-save" disabled={salvando} onClick={() => { void commit().then(ok => { if (ok) onClose(); }); }}>
                  {salvando ? 'Criando…' : 'Criar tarefa'}
                </button>
              </>
            ) : (
              <>
                <button className="modal-btn-done" onClick={() => { void commit(); }} disabled={!dirty || salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
                <button className="modal-btn-save" disabled={salvando} onClick={() => { void commit().then(ok => { if (ok) onClose(); }); }}>Salvar e fechar</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
    {dialogoDescarte}
    {dialogoRecarregar}
    </>
  ), document.body);
}
