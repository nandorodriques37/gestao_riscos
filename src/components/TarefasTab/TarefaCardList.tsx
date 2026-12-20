import type { EnrichedTaskRow } from '../../lib/taskRows';
import { initials } from '../../lib/taskRows';
import { GlifoEstadoTarefa } from '../common/EstadoTarefa';
import { estadoDaLinha } from './estadoDaLinha';
import { AnexosBadge } from './AnexosBadge';
import { VinculoChip } from './VinculoChip';
import { PrazoCell } from './PrazoCell';
import type { Pessoa } from '../../types';
import { GrupoCabecalho, type GrupoLista } from './GrupoCabecalho';
import { NovaTarefaEmLinha } from './NovaTarefaEmLinha';
import { useSelecao } from './selecao';
import { MarcarTarefa } from './MarcarTarefa';
import { DeclararDono, FilaSelect, ParadoNaFila, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';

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
 * O que o cartão mostra é o que se escaneia numa lista — estado, título, fila,
 * prazo, sinais e dono, em ~100px; tipo, status por extenso e detalhes ficam
 * no modal, que abre ao toque como na tabela.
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
                {aberto && <NovaTarefaEmLinha grupo={g} />}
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
  const estado = estadoDaLinha(row);
  const titulo = t.tarefa || 'sem título';
  const selecao = useSelecao();
  const marcada = selecao.ativa && selecao.marcadas.has(t.id);

  // Sem `role="button"` no cartão: ele tem select e botões dentro, e um botão
  // não pode conter outro. Quem abre pelo teclado é o TÍTULO; o toque no resto
  // do cartão continua abrindo, como na linha da tabela.
  return (
    <div
      className="risk-card tarefa-card"
      data-tier={sinais.includes('risco_critico') ? 'critico' : undefined}
      data-tarefa-id={t.id}
      data-marcada={marcada || undefined}
      onClick={e => (selecao.ativa ? selecao.alternar(t.id, e.shiftKey) : onOpen(idx))}
    >
      {/* Concluir sem abrir o modal: é a edição que mais se faz no celular. O
          glifo é o estado — a pílula de status repetia a mesma coisa. */}
      {selecao.ativa ? <span className="tarefa-card-marcar"><MarcarTarefa id={t.id} titulo={titulo} /></span> : (
      <button
        className="done-btn"
        data-estado={estado}
        aria-pressed={concluida}
        aria-label={concluida ? `Reabrir tarefa: ${titulo}` : `Concluir tarefa: ${titulo}`}
        title={`${normSt} · ${concluida ? 'Reabrir' : 'Concluir'}`}
        onClick={e => { e.stopPropagation(); onToggleConcluida(idx); }}
        onKeyDown={e => e.stopPropagation()}
      >
        <GlifoEstadoTarefa estado={estado} />
        <span className="sr-only">{normSt}</span>
      </button>
      )}

      <div className="tarefa-card-corpo">
        <button
          type="button"
          className="tarefa-card-titulo"
          data-concluida={concluida || undefined}
          aria-label={`Editar tarefa: ${titulo}`}
          onClick={e => { e.stopPropagation(); onOpen(idx); }}
        >
          {t.tarefa || '(sem título)'}
        </button>
        {t.quem_aguarda?.trim() && normSt !== 'Concluída' && normSt !== 'Cancelada' && (
          <span className="tarefa-aguarda">
            <span className="tarefa-aguarda-rotulo">Aguarda</span> {t.quem_aguarda}
          </span>
        )}

        <div className="tarefa-card-meta">
          <FilaSelect row={row} onFila={onFila} />
          <ParadoNaFila row={row} />
          <PrazoCell prazo={t.prazo} atrasada={atrasada} rotina={!!vinculo?.rotina} venceEm={venceEmDias} />
          <AnexosBadge quantidade={t.anexos?.length ?? 0} />
          <span className="tarefa-card-dono">
            {dono ? (
              <span className="owner-cell" title={dono}>
                <span className="owner-avatar" aria-hidden="true">{initials(dono)}</span>
                <span className="owner-name">{dono.split(' ')[0]}</span>
              </span>
            ) : (
              <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />
            )}
          </span>
        </div>

        {vinculo && (
          <div className="tarefa-card-risco">
            <SinaisChips row={row} />
            <VinculoChip vinculo={vinculo} />
          </div>
        )}
      </div>
    </div>
  );
}
