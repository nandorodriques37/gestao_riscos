import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, closestCorners,
  useSensor, useSensors,
  type Announcements, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { TASK_STATUSES } from '../../types';
import type { KanbanGroupBy } from '../../lib/uiPrefs';
import { agruparPorFrente, frenteDaLinha } from '../../lib/agrupamentoFrente';
import { KanbanColumn } from './KanbanColumn';
import { KanbanCard, KanbanCardFace } from './KanbanCard';
import type { MoveOption } from './MoveMenu';
import type { Pessoa, TaskStatus } from '../../types';
import { agruparPorDono, grupoDaLinha, type OpcaoDono } from '../../lib/agrupamentoDono';
import { colunasDaFila, compararNaFaixa } from '../../lib/agrupamentoFila';
import { FILAS } from '../../lib/filaTarefas';
import { ATALHO_FILA, ROTULO_FILA } from '../../lib/filaRotulos';
import { plural } from '../../lib/portfolioLabels';
import type { AoDeclararDono, AoMudarFila } from './FilaControles';

interface TarefasKanbanProps {
  rows: EnrichedTaskRow[];
  groupBy: KanbanGroupBy;
  /** Recebe o índice da tarefa no array e o id da coluna de destino. */
  onMove: (idx: number, columnId: string) => void;
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  /** "+ Adicionar tarefa" da coluna: o id dela, para o rascunho nascer nela. */
  onAdd: (columnId: string) => void;
  onDraggingChange: (dragging: boolean) => void;
  /** Fichas, para nomear as colunas quando o quadro é por responsável. */
  pessoas: Pessoa[];
  /**
   * Para quem a tarefa pode ser passada pelo menu ⋯ — todo o cadastro ativo,
   * não só quem já tem coluna: passar para quem está livre é o caso comum.
   */
  opcoesDono: OpcaoDono[];
  /** Mudança de status pelo menu, quando a coluna não é o status. */
  onStatus: (idx: number, status: TaskStatus) => void;
  /** Troca de fila (menu ⋯ e teclas 1·2·3) e "Declarar dono" no card. */
  onFila: AoMudarFila;
  onDono: AoDeclararDono;
  /**
   * Todas as tarefas do quadro, antes de busca e filtros, para as vagas do
   * Agora de cada pessoa na coluna por responsável.
   */
  todas?: readonly EnrichedTaskRow[];
}

interface Column {
  id: string;
  label: string;
  rows: EnrichedTaskRow[];
  /** Linha de apoio do cabeçalho (atrasadas, risco crítico). */
  sub?: string;
  semDono?: boolean;
  /** Encerradas: só para ler — não é destino de drop nem de criação. */
  soLeitura?: boolean;
}

function buildColumns(
  rows: EnrichedTaskRow[], groupBy: KanbanGroupBy, pessoas: Pessoa[], todas: readonly EnrichedTaskRow[],
): Column[] {
  // Dentro de cada coluna, o que pede atenção primeiro: mais sinais, depois o
  // prazo mais próximo — a mesma ordem de trabalho da Lista agrupada por fila.
  const ordenadas = rows.slice().sort(compararNaFaixa);

  // Uma coluna por pessoa que tem tarefa na tela, na ordem da Lista agrupada:
  // mais atrasadas primeiro, "Sem dono" no fim. Quem não tem tarefa não vira
  // coluna vazia — recebe pelo menu ⋯ do card.
  if (groupBy === 'responsavel') {
    return agruparPorDono(ordenadas, pessoas, todas).map(g => ({
      id: g.id,
      label: g.nome,
      rows: g.linhas,
      semDono: g.semDono,
      sub: [
        g.atrasadas > 0 ? plural(g.atrasadas, 'atrasada', 'atrasadas') : '',
        g.riscoCritico > 0 ? `${g.riscoCritico} risco crítico` : '',
        g.agora ? (g.agora.cheio && !g.agora.excedido ? 'Agora cheio' : `Agora ${g.agora.ocupadas} de ${g.agora.limite}`) : '',
      ].filter(Boolean).join(' · ') || undefined,
    }));
  }

  // Uma coluna por frente (tipo) com tarefa na tela, "Sem frente" no fim.
  // Soltar noutra coluna troca o tipo da tarefa pela grafia da coluna.
  if (groupBy === 'frente') {
    return agruparPorFrente(ordenadas).map(g => ({
      id: g.id,
      label: g.nome,
      rows: g.linhas,
      sub: [
        g.atrasadas > 0 ? plural(g.atrasadas, 'atrasada', 'atrasadas') : '',
        g.riscoCritico > 0 ? `${g.riscoCritico} risco crítico` : '',
      ].filter(Boolean).join(' · ') || undefined,
    }));
  }

  // Três colunas fixas, mesmo vazias: cada uma é um destino de drop, e o Agora
  // vazio é informação ("ninguém está tocando nada agora").
  if (groupBy === 'fila') {
    const porFaixa = colunasDaFila(ordenadas);
    const faixas: Column[] = FILAS.map(f => ({
      id: f,
      label: ROTULO_FILA[f],
      rows: porFaixa[f],
      sub: [
        porFaixa[f].filter(r => r.atrasada).length > 0
          ? plural(porFaixa[f].filter(r => r.atrasada).length, 'atrasada', 'atrasadas') : '',
      ].filter(Boolean).join(' · ') || undefined,
    }));
    // Encerradas só aparecem quando a situação as traz, e numa coluna própria.
    if (porFaixa.encerradas.length > 0) {
      faixas.push({ id: COLUNA_ENCERRADAS, label: 'Encerradas', rows: porFaixa.encerradas, soLeitura: true });
    }
    return faixas;
  }

  // Status é texto livre no banco. Além dos três oficiais, qualquer valor que
  // `normTaskStatus` não reconheça vira uma coluna própria — sem isso, uma tarefa
  // marcada como "Bloqueado" simplesmente sumiria do quadro.
  const extras = [...new Set(
    ordenadas.map(r => r.normSt).filter(s => !(TASK_STATUSES as readonly string[]).includes(s)),
  )];
  return [...TASK_STATUSES, ...extras].map(id => ({
    id,
    label: id,
    rows: ordenadas.filter(r => r.normSt === id),
  }));
}

const COLUNA_ENCERRADAS = 'encerradas';

/** Coluna vazia diz o que o drop vai fazer, não só que está vazia. */
function dicaDeDrop(groupBy: KanbanGroupBy, label: string): string {
  if (groupBy === 'responsavel') return `Solte aqui para passar a tarefa para ${label}`;
  if (groupBy === 'status') return `Solte aqui para marcar como ${label}`;
  if (groupBy === 'frente') return `Solte aqui para passar a tarefa para a frente ${label}`;
  return `Solte aqui para mover para ${label}`;
}

const instrucoes = {
  draggable:
    'Para mover a tarefa, arraste o card até outra coluna. '
    + 'Sem mouse, use o botão de reticências do card e escolha o destino, '
    + 'ou, com o card focado, as teclas 1, 2 e 3 para Agora, Próximo e Depois.',
};

export function TarefasKanban({
  rows, groupBy, onMove, onOpen, onToggleConcluida, onAdd, onDraggingChange, pessoas, opcoesDono, onStatus,
  onFila, onDono, todas = rows,
}: TarefasKanbanProps) {
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  // O teto da coluna é "o que sobra da viewport abaixo do quadro" — é isso que
  // mantém o cabeçalho e o rodapé da coluna à vista enquanto os cards rolam.
  // Medir o próprio quadro em vez de chutar um offset fixo é o que faz isso
  // continuar certo quando a faixa de KPIs quebra em duas linhas.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const medir = () => {
      const topo = el.getBoundingClientRect().top + window.scrollY;
      el.style.setProperty('--kanban-offset', `${Math.round(topo) + 24}px`);
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  // Mouse e toque em sensores separados: o TouchSensor só arma depois de 200ms
  // parado, que é o que deixa o dedo rolar o quadro sem levantar um card.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
  );

  const columns = useMemo(() => buildColumns(rows, groupBy, pessoas, todas), [rows, groupBy, pessoas, todas]);
  const porResponsavel = groupBy === 'responsavel';
  const porFila = groupBy === 'fila';

  const moveOptions: MoveOption[] = useMemo(
    () => (porResponsavel
      ? opcoesDono.map(o => ({ id: o.id, label: o.nome }))
      : columns.filter(c => !c.soLeitura).map(c => ({ id: c.id, label: c.label, atalho: porFila ? ATALHO_FILA[c.id as keyof typeof ATALHO_FILA] : undefined }))),
    [porResponsavel, porFila, opcoesDono, columns],
  );

  // O leitor de tela anuncia a coluna pelo nome, não pelo id (que é um uuid
  // quando a coluna é uma pessoa).
  const nomeDaColuna = (id: string | number) => columns.find(c => c.id === String(id))?.label ?? String(id);

  const draggingRow = draggingIdx != null ? rows.find(r => r.idx === draggingIdx) ?? null : null;

  function colunaDe(row: EnrichedTaskRow): string {
    if (groupBy === 'responsavel') return grupoDaLinha(row);
    if (groupBy === 'frente') return frenteDaLinha(row);
    return groupBy === 'fila' ? row.fila : row.normSt;
  }

  function handleDragStart(e: DragStartEvent) {
    setDraggingIdx(Number(e.active.id));
    onDraggingChange(true);
  }

  function finish() {
    setDraggingIdx(null);
    onDraggingChange(false);
  }

  function handleDragEnd(e: DragEndEvent) {
    finish();
    const destino = e.over?.id;
    if (destino == null) return;
    const idx = Number(e.active.id);
    const row = rows.find(r => r.idx === idx);
    if (!row || colunaDe(row) === destino) return;
    onMove(idx, String(destino));
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const row = rows.find(r => r.idx === Number(active.id));
      return `Pegou a tarefa ${row?.task.tarefa || 'sem título'}.`;
    },
    onDragOver: ({ over }) => (over ? `Sobre a coluna ${nomeDaColuna(over.id)}.` : 'Fora de qualquer coluna.'),
    onDragEnd: ({ active, over }) => {
      const row = rows.find(r => r.idx === Number(active.id));
      const nome = row?.task.tarefa || 'sem título';
      return over ? `Tarefa ${nome} levada para ${nomeDaColuna(over.id)}.` : `Tarefa ${nome} devolvida ao lugar.`;
    },
    onDragCancel: () => 'Movimento cancelado.',
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={finish}
      accessibility={{ announcements, screenReaderInstructions: instrucoes }}
    >
      <div className="kanban-board" ref={boardRef}>
        {columns.map(col => (
          <KanbanColumn
            key={col.id}
            id={col.id}
            label={col.label}
            sub={col.sub}
            semDono={col.semDono}
            count={col.rows.length}
            emptyHint={dicaDeDrop(groupBy, col.label)}
            soLeitura={col.soLeitura}
            onAdd={() => onAdd(col.id)}
          >
            {col.rows.map(row => (
              <KanbanCard
                key={row.idx}
                row={row}
                currentColumnId={col.id}
                moveOptions={moveOptions}
                moveTitulo={porResponsavel ? 'Passar para' : 'Mover para'}
                onMove={onMove}
                onStatus={porResponsavel ? onStatus : undefined}
                onOpen={onOpen}
                onToggleConcluida={onToggleConcluida}
                onFila={onFila}
                onDono={onDono}
                pessoas={pessoas}
                porFila={porFila}
              />
            ))}
          </KanbanColumn>
        ))}
      </div>

      {/* O card levantado; o original fica no lugar, esmaecido, servindo de espaço reservado. */}
      <DragOverlay dropAnimation={null}>
        {draggingRow && (
          <div className="kanban-card kanban-card-overlay" data-tier={draggingRow.sinais.includes('risco_critico') ? 'critico' : undefined}>
            <KanbanCardFace
              row={draggingRow}
              currentColumnId={colunaDe(draggingRow)}
              moveOptions={moveOptions}
              moveTitulo={porResponsavel ? 'Passar para' : 'Mover para'}
              onMove={onMove}
              onToggleConcluida={onToggleConcluida}
              onFila={onFila}
              onDono={onDono}
              pessoas={pessoas}
              porFila={porFila}
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
