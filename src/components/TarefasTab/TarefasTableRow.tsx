import type { EnrichedTaskRow } from '../../lib/taskRows';
import { initials } from '../../lib/taskRows';
import { taskStatusKind } from '../../lib/taskCalculations';
import { onActivateKey } from '../../lib/a11y';
import { AnexosBadge } from './AnexosBadge';
import { VinculoChip } from './VinculoChip';
import { PrazoCell } from './PrazoCell';
import { DeclararDono, FilaSelect, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';
import type { Pessoa } from '../../types';

interface TarefasTableRowProps {
  row: EnrichedTaskRow;
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  onDelete: (idx: number) => void;
  /** Agrupada por responsável, a coluna sai: o cabeçalho do grupo já diz quem é. */
  semResponsavel?: boolean;
  /** Troca de fila na própria linha. */
  onFila: AoMudarFila;
  /** "Declarar dono" para a tarefa aberta sem dono, e as fichas que ele oferece. */
  onDono: AoDeclararDono;
  pessoas: readonly Pessoa[];
}

export function TarefasTableRow({
  row, onOpen, onToggleConcluida, onDelete, semResponsavel = false, onFila, onDono, pessoas,
}: TarefasTableRowProps) {
  const { task: t, normSt, idx, vinculo, dono, atrasada, sinais, venceEmDias } = row;
  const concluida = normSt === 'Concluída';
  const semDonoAberta = !t.dono_id && normSt !== 'Concluída' && normSt !== 'Cancelada';
  const titulo = t.tarefa || 'sem título';

  // Enter/Espaço num botão da linha dispara o clique do próprio botão; sem
  // barrar o keydown, o handler do <tr> abriria o modal logo em seguida.
  const stopKey = (e: React.KeyboardEvent) => e.stopPropagation();

  return (
    <tr
      onClick={() => onOpen(idx)}
      onKeyDown={onActivateKey(() => onOpen(idx))}
      tabIndex={0}
      role="button"
      aria-label={`Editar tarefa: ${t.tarefa || 'sem título'}`}
      data-tier={sinais.includes('risco_critico') ? 'critico' : undefined}
      data-tarefa-id={t.id}
    >
      {/* Acento à esquerda só quando a linha mitiga risco crítico — a cor é
          sinal, não decoração. A zebra saiu junto com a da aba Registro:
          hairline entre linhas lê mais limpo e não briga com o fundo dos chips. */}
      <td className="linha-acento" title={t.tipo}>
        {t.tipo ? <span className="type-tag">{t.tipo}</span> : '—'}
      </td>
      <td className="tarefa-cell" title={t.tarefa}>
        {/* Envelope próprio porque a <td> não pode virar flex: no Compacto o
            título, o selo e o chip do risco dividem UMA linha (table.css). */}
        <div className="tarefa-cell-corpo">
          <span className="clamp-2">{t.tarefa}</span>
          <AnexosBadge quantidade={t.anexos?.length ?? 0} />
          {vinculo && <VinculoChip vinculo={vinculo} />}
          <SinaisChips row={row} />
          {semResponsavel && <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />}
        </div>
      </td>
      <td className="center">
        <FilaSelect row={row} onFila={onFila} />
      </td>
      <td className="center">
        <span className="badge" data-badge={taskStatusKind(normSt)}>{normSt}</span>
      </td>
      <td className="center">
        <PrazoCell prazo={t.prazo} atrasada={atrasada} rotina={!!vinculo?.rotina} venceEm={venceEmDias} />
      </td>
      {!semResponsavel && (
        <td title={semDonoAberta && dono ? `Sem dono declarado — o texto antigo dizia "${dono}"` : dono}>
          <div className="owner-cell">
            {/* Aberta sem dono_id: só "Declarar dono". O nome do texto antigo
                ao lado espremia o select e sobrava um avatar sem nome. */}
            {dono && !semDonoAberta ? (
              <>
                <span className="owner-avatar" aria-hidden="true">{initials(dono)}</span>
                <span className="owner-name">{dono}</span>
              </>
            ) : !semDonoAberta && '—'}
            <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />
          </div>
        </td>
      )}
      <td className="center">
        {/* Conclui direto da linha, sem abrir os detalhes. Clicar de novo reabre. */}
        <button
          className="done-btn"
          onClick={e => { e.stopPropagation(); onToggleConcluida(idx); }}
          onKeyDown={stopKey}
          aria-pressed={concluida}
          aria-label={concluida ? `Reabrir tarefa: ${titulo}` : `Concluir tarefa: ${titulo}`}
          title={concluida ? 'Reabrir tarefa' : 'Concluir tarefa'}
        >
          <span className="done-check" aria-hidden="true" />
        </button>
      </td>
      <td className="center">
        <button
          className="delete-btn"
          onClick={e => { e.stopPropagation(); onDelete(idx); }}
          onKeyDown={stopKey}
          aria-label={`Excluir tarefa: ${titulo}`}
        >
          ×
        </button>
      </td>
    </tr>
  );
}
