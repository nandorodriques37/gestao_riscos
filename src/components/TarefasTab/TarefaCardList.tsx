import type { EnrichedTaskRow } from '../../lib/taskRows';
import { initials } from '../../lib/taskRows';
import { taskStatusKind } from '../../lib/taskCalculations';
import { onActivateKey } from '../../lib/a11y';
import { AnexosBadge } from './AnexosBadge';
import { VinculoChip } from './VinculoChip';
import { PrazoCell } from './PrazoCell';
import type { Pessoa } from '../../types';
import { GrupoCabecalho, type GrupoLista } from './GrupoCabecalho';
import { DeclararDono, FilaSelect, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';

interface TarefaCardListProps {
  rows: EnrichedTaskRow[];
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  /** Mesmo agrupamento da tabela; ausente = lista corrida. */
  grupos?: GrupoLista[] | null;
  fechados?: readonly string[];
  onToggleGrupo?: (id: string) => void;
  onFila: AoMudarFila;
  onDono: AoDeclararDono;
  pessoas: readonly Pessoa[];
}

/**
 * Alternativa à tabela de 15 colunas para telas estreitas — o mesmo papel que
 * `RegistroTab/RiskCardList` cumpre para os riscos, e por isso no mesmo
 * vocabulário (`.risk-card`).
 *
 * A aba Registro ganhou cartões há tempos; a de Tarefas não, e a diferença
 * passou despercebida porque a regra em `styles/responsive.css` esconde
 * `.table-wrap` — que é a tabela do Registro. A de Tarefas é `.tarefas-table-wrap`
 * e continuava lá: no celular, a principal superfície de execução do app era
 * uma planilha de ~1480px rolando de lado.
 *
 * Visibilidade controlada por @media em `styles/responsive.css` — a tabela e os
 * cartões nunca aparecem juntos, e o modo salvo (lista ⇄ quadro) continua
 * valendo, porque nenhum dos dois monta condicionalmente por largura.
 *
 * O que o cartão mostra é o que se escaneia numa lista — a fila, o prazo e os
 * sinais; os detalhes ficam no modal, que abre ao toque como na tabela.
 */
export function TarefaCardList({
  rows, onOpen, onToggleConcluida, grupos = null, fechados = [], onToggleGrupo = () => {},
  onFila, onDono, pessoas,
}: TarefaCardListProps) {
  const cartao = (row: EnrichedTaskRow) => (
    <TarefaCard
      key={row.idx} row={row} onOpen={onOpen} onToggleConcluida={onToggleConcluida}
      onFila={onFila} onDono={onDono} pessoas={pessoas}
    />
  );

  if (grupos) {
    return (
      <div className="tarefa-card-list" data-agrupada>
        {grupos.map(g => {
          const aberto = !fechados.includes(g.id);
          const corpoId = `tarefas-cartoes-grupo-${g.id}`;
          return (
            <section key={g.id} className="tarefa-card-grupo" aria-label={g.nome}>
              <GrupoCabecalho grupo={g} aberto={aberto} onToggle={() => onToggleGrupo(g.id)} controla={corpoId} />
              <div id={corpoId} className="tarefa-card-grupo-corpo" hidden={!aberto}>
                {aberto && g.linhas.map(cartao)}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  return <div className="tarefa-card-list">{rows.map(cartao)}</div>;
}

interface TarefaCardProps {
  row: EnrichedTaskRow;
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  onFila: AoMudarFila;
  onDono: AoDeclararDono;
  pessoas: readonly Pessoa[];
}

function TarefaCard({ row, onOpen, onToggleConcluida, onFila, onDono, pessoas }: TarefaCardProps) {
  const { task: t, normSt, idx, vinculo, dono, atrasada, sinais, venceEmDias } = row;
  const concluida = normSt === 'Concluída';

  return (
    <div
      className="risk-card"
      data-tier={sinais.includes('risco_critico') ? 'critico' : undefined}
      data-tarefa-id={t.id}
      role="button"
      tabIndex={0}
      aria-label={`Editar tarefa: ${t.tarefa || 'sem título'}`}
      onClick={() => onOpen(idx)}
      onKeyDown={onActivateKey(() => onOpen(idx))}
    >
      <div className="risk-card-top">
        <span className="risk-card-combo">{t.tipo || 'Sem tipo'}</span>
        {/* Concluir sem abrir o modal: é a edição que mais se faz no
            celular, e a que menos justifica um formulário inteiro. */}
        <button
          className="done-btn"
          aria-pressed={concluida}
          aria-label={concluida ? `Reabrir ${t.tarefa || 'tarefa'}` : `Concluir ${t.tarefa || 'tarefa'}`}
          title={concluida ? 'Reabrir' : 'Concluir'}
          onClick={e => { e.stopPropagation(); onToggleConcluida(idx); }}
          onKeyDown={e => e.stopPropagation()}
        >
          <span className="done-check" aria-hidden="true" />
        </button>
      </div>

      <div className="risk-card-risco" data-concluida={concluida || undefined}>
        {t.tarefa || '(sem título)'}
      </div>

      <div className="risk-card-badges">
        <FilaSelect row={row} onFila={onFila} />
        <span className="badge" data-badge={taskStatusKind(normSt)}>{normSt}</span>
        <PrazoCell prazo={t.prazo} atrasada={atrasada} rotina={!!vinculo?.rotina} venceEm={venceEmDias} />
        <SinaisChips row={row} />
      </div>

      {vinculo && <VinculoChip vinculo={vinculo} />}

      <div className="risk-card-meta">
        {dono ? (
          <span className="owner-cell">
            <span className="owner-avatar" aria-hidden="true">{initials(dono)}</span>
            <span className="owner-name">{dono}</span>
          </span>
        ) : (
          <span className="muted">Sem dono</span>
        )}
        <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />
        <AnexosBadge quantidade={t.anexos?.length ?? 0} />
      </div>
    </div>
  );
}
