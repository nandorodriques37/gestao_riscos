import type { CSSProperties, ReactNode } from 'react';
import type { ColWidths, Density, Pessoa, TaskSortKey } from '../../types';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { TASK_COLUMNS } from './columns';
import { TarefasTableRow } from './TarefasTableRow';
import { onActivateKey } from '../../lib/a11y';
import { EmptyState } from '../common/EmptyState';
import { TarefaCardList } from './TarefaCardList';
import { GrupoCabecalho, type GrupoLista } from './GrupoCabecalho';
import { NovaTarefaEmLinha } from './NovaTarefaEmLinha';
import type { AoDeclararDono, AoMudarFila } from './FilaControles';
import type { AoDefinirPrazo } from './DefinirPrazo';
import { useEstavel } from '../../hooks/useEstavel';

interface TarefasTableProps {
  rows: EnrichedTaskRow[];
  colWidths: ColWidths;
  onColWidthChange: (id: string, width: number) => void;
  sortKey: TaskSortKey;
  sortDir: 'asc' | 'desc';
  onSort: (key: NonNullable<TaskSortKey>) => void;
  onOpenEdit: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  emptyMessage?: string;
  emptyHint?: string;
  density: Density;
  /** Presente = Lista agrupada (por fila ou por responsável). Ausente = a tabela de sempre. */
  grupos?: GrupoLista[] | null;
  /** Só o agrupamento por responsável tira a coluna Responsável: o cabeçalho já diz quem é. */
  porResponsavel?: boolean;
  /** Agrupada por frente: o grupo já diz o tipo, e a sobrelinha o repetia. */
  porFrente?: boolean;
  /** Troca de fila e declaração de dono, direto na linha. */
  onFila: AoMudarFila;
  onDono: AoDeclararDono;
  /** "definir prazo →" na célula vazia. */
  onPrazo: AoDefinirPrazo;
  pessoas: readonly Pessoa[];
  /** ids dos grupos recolhidos. */
  fechados?: readonly string[];
  onToggleGrupo?: (id: string) => void;
  /** Busca vigente, para a linha mostrar de onde veio o que casou. */
  busca?: string;
  /** `<ContagemTarefas>`, no cabeçalho da coluna Tarefa. */
  contagem?: ReactNode;
}

function startColResize(e: React.MouseEvent, id: string, startWidth: number, onWidthChange: (id: string, w: number) => void) {
  e.preventDefault();
  e.stopPropagation();
  const startX = e.clientX;
  const onMove = (ev: MouseEvent) => {
    const w = Math.max(44, startWidth + (ev.clientX - startX));
    onWidthChange(id, w);
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    document.body.style.userSelect = '';
  };
  document.body.style.userSelect = 'none';
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

export function TarefasTable({
  rows, colWidths, onColWidthChange, sortKey, sortDir, onSort, onOpenEdit, onToggleConcluida,
  emptyMessage, emptyHint, density, grupos = null, porResponsavel = false, porFrente = false, fechados = [], onToggleGrupo = () => {},
  onFila, onDono, onPrazo, pessoas, busca = '', contagem,
}: TarefasTableProps) {
  // Identidade fixa: as linhas são memoizadas (ver `TarefasTableRow`).
  const abrir = useEstavel(onOpenEdit);
  const concluir = useEstavel(onToggleConcluida);
  const fila = useEstavel(onFila);
  const dono = useEstavel(onDono);
  const prazo = useEstavel(onPrazo);

  const isEmpty = rows.length === 0 && !!emptyMessage;
  const agrupada = grupos != null;
  const colunas = porResponsavel ? TASK_COLUMNS.filter(c => c.id !== 'responsavel') : TASK_COLUMNS;

  const linha = (row: EnrichedTaskRow) => (
    <TarefasTableRow
      key={row.idx}
      row={row}
      onOpen={abrir}
      onToggleConcluida={concluir}
      semResponsavel={porResponsavel}
      onFila={fila}
      onDono={dono}
      onPrazo={prazo}
      pessoas={pessoas}
      busca={busca}
    />
  );

  return (
    <>
      <div
        className={`tarefas-table-wrap${density === 'compact' ? ' density-compact' : ''}`}
        data-por-frente={porFrente || undefined}
      >
      <table className="risk-table">
        <thead>
          <tr>
            {colunas.map(col => {
              const width = colWidths[col.id] ?? col.width;
              // Agrupada por fila, a ordem por fila já é a dos grupos: o
              // cabeçalho invertia a seta e nada mudava. Fica sem ordenação.
              const sortable = !!col.sortKey && !(col.sortKey === 'fila' && agrupada && !porResponsavel);
              const isSorted = sortable && sortKey === col.sortKey;
              const arrow = isSorted ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '';
              const ariaSort = isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : sortable ? 'none' : undefined;
              return (
                <th
                  key={col.id}
                  className={sortable ? 'sortable' : ''}
                  data-col={col.id}
                  // O leitor de tela lê o cabeçalho a cada célula: só o nome da
                  // coluna, sem a contagem que mora junto dele.
                  abbr={col.label || undefined}
                  // Por variável e não `width` direto: a coluna Tarefa solta a
                  // largura gravada e a tabela cabe na tela (table.css).
                  style={{ '--col-w': `${width}px` } as CSSProperties}
                  title={col.id === 'tarefa' ? undefined : sortable ? 'Clique para ordenar · arraste a borda para redimensionar' : 'Arraste a borda direita para redimensionar'}
                  aria-sort={ariaSort}
                  tabIndex={sortable ? 0 : undefined}
                  onClick={sortable ? () => onSort(col.sortKey as NonNullable<TaskSortKey>) : undefined}
                  onKeyDown={sortable ? onActivateKey(() => onSort(col.sortKey as NonNullable<TaskSortKey>)) : undefined}
                >
                  {col.label}{arrow}
                  {col.id === 'tarefa' && contagem}
                  {/* A Tarefa fica com o que sobra (table.css): arrastar a
                      borda dela não teria efeito. */}
                  {col.id !== 'tarefa' && (
                    <div
                      className="col-grip"
                      onMouseDown={e => startColResize(e, col.id, width, onColWidthChange)}
                      onClick={e => e.stopPropagation()}
                    />
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        {/* Agrupada: um <tbody> por pessoa — é o "grupo de linhas" da própria
            tabela, e o leitor de tela anuncia o cabeçalho de cada um. */}
        {agrupada ? grupos.map(g => {
          const aberto = !fechados.includes(g.id);
          const corpoId = `tarefas-grupo-${g.id}`;
          return (
            <tbody key={g.id} id={corpoId} className="grupo-tbody" data-aberto={aberto || undefined}>
              <tr className="grupo-linha">
                <th colSpan={colunas.length} scope="rowgroup">
                  <GrupoCabecalho grupo={g} aberto={aberto} onToggle={() => onToggleGrupo(g.id)} controla={corpoId} />
                </th>
              </tr>
              {aberto && <NovaTarefaEmLinha grupo={g} colSpan={colunas.length} />}
              {aberto && g.linhas.map(linha)}
            </tbody>
          );
        }) : (
          <tbody>{rows.map(linha)}</tbody>
        )}
      </table>
      </div>

      {/* Celular: um cartão por tarefa (ver styles/responsive.css — escondido em
          telas largas, e a tabela escondida onde ele aparece). */}
      <TarefaCardList
        rows={rows}
        onOpen={onOpenEdit}
        onToggleConcluida={onToggleConcluida}
        grupos={grupos}
        fechados={fechados}
        onToggleGrupo={onToggleGrupo}
        onFila={onFila}
        onDono={onDono}
        pessoas={pessoas}
      />

      {/* Fora dos dois de propósito: dentro do envelope da tabela, a mensagem
          de "nenhuma tarefa" sumia junto com ela no celular. É onde o
          `RiskTable` já a coloca. */}
      {isEmpty && <EmptyState message={emptyMessage} hint={emptyHint} />}
    </>
  );
}
