import { memo, useMemo, type KeyboardEvent, type SyntheticEvent } from 'react';
import type { Density, Pessoa, TaskSortKey, TaskStatus } from '../../types';
import { diasDeAtraso, type EnrichedTaskRow } from '../../lib/taskRows';
import { ATALHO_FILA, ROTULO_FILA, filaDaTecla, rotuloAtraso, rotuloVencimento } from '../../lib/filaRotulos';
import { FILAS, type AcimaDoLimite, type Fila } from '../../lib/filaTarefas';
import { formatarData } from '../../lib/portfolioLabels';
import { trechoDaBusca } from '../../lib/trechoBusca';
import type { ListGroupBy } from '../../lib/uiPrefs';
import { useEstavel } from '../../hooks/useEstavel';
import { EmptyState } from '../common/EmptyState';
import { AnexosBadge } from './AnexosBadge';
import { BotaoConcluir } from './BotaoConcluir';
import { DefinirPrazo, type AoDefinirPrazo } from './DefinirPrazo';
import { DeclararDono, FilaSelect, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';
import type { GrupoLista } from './gruposDaLista';
import type { VerSemana } from './FaixaPessoa';
import { GrupoTarefas } from './GrupoTarefas';
import { MarcarTarefa } from './MarcarTarefa';
import { MoveMenu, type MoveOption } from './MoveMenu';
import { useSelecao } from './selecao';
import { useSemAgora } from './semAgora';
import { VinculoChip } from './VinculoChip';

/** O agrupamento decide que coluna sai: o que a faixa já diz não se repete na linha. */
type PorLista = ListGroupBy | 'semana';
const semFila = (por: PorLista) => por === 'fila' || por === 'semana';
const semDono = (por: PorLista) => por === 'responsavel' || por === 'semana';

const DESTINOS: MoveOption[] = FILAS.map(f => ({ id: f, label: ROTULO_FILA[f], atalho: ATALHO_FILA[f] }));

interface AcoesDaLinha {
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  onFila: AoMudarFila;
  onDono: AoDeclararDono;
  onPrazo: AoDefinirPrazo;
  onStatus: (idx: number, status: TaskStatus) => void;
}

export interface ListaTarefasProps extends AcoesDaLinha {
  rows: EnrichedTaskRow[];
  /** `null` = sem grupo: a lista corrida. */
  grupos: GrupoLista[] | null;
  por: PorLista;
  density: Density;
  sortKey?: TaskSortKey;
  sortDir?: 'asc' | 'desc';
  /** Ausente = a ordem é fixa (a Semana). */
  onSort?: (coluna: NonNullable<TaskSortKey>) => void;
  /** ids dos grupos recolhidos. */
  fechados: readonly string[];
  /** Ausente = todos abertos: com um recorte ligado, esconder o que ele achou seria um segundo filtro. */
  onToggleGrupo?: (id: string) => void;
  pessoas: readonly Pessoa[];
  /** Busca vigente, para a linha mostrar de onde veio o que casou. */
  busca?: string;
  excesso?: readonly AcimaDoLimite[];
  atrasadasNoTitulo?: number;
  /** Por responsável: o caminho da faixa da pessoa para a Semana dela. */
  verSemana?: VerSemana;
  emptyMessage?: string;
  emptyHint?: string;
}

/** A Lista e a Semana: uma linha por tarefa, a mesma no computador e no celular. */
export function ListaTarefas({
  rows, grupos, por, density, sortKey = null, sortDir = 'asc', onSort, fechados, onToggleGrupo,
  pessoas, busca = '', excesso, atrasadasNoTitulo, verSemana, emptyMessage, emptyHint, ...acoes
}: ListaTarefasProps) {
  // Identidade fixa: as linhas são memoizadas.
  const fixas: AcoesDaLinha = {
    onOpen: useEstavel(acoes.onOpen),
    onToggleConcluida: useEstavel(acoes.onToggleConcluida),
    onFila: useEstavel(acoes.onFila),
    onDono: useEstavel(acoes.onDono),
    onPrazo: useEstavel(acoes.onPrazo),
    onStatus: useEstavel(acoes.onStatus),
  };
  if (rows.length === 0 && emptyMessage) return <EmptyState message={emptyMessage} hint={emptyHint} />;

  const linha = (row: EnrichedTaskRow) => <Linha key={row.task.id} row={row} por={por} pessoas={pessoas} busca={busca} {...fixas} />;
  const ordem = (coluna: NonNullable<TaskSortKey>, rotulo: string) => (
    <span>{onSort ? <Ordenar coluna={coluna} rotulo={rotulo} sortKey={sortKey} sortDir={sortDir} onSort={onSort} /> : rotulo}</span>
  );

  return (
    <section
      className="card rol links-curtos tf-rol" aria-label="Tarefas"
      data-por={por} data-compacta={density === 'compact' || undefined}
    >
      {/* Por responsável as colunas são as das faixas: a tela compara pessoas. */}
      {por === 'responsavel' ? (
        <div className="rol-colunas">
          <span>Pessoa</span><span>Agora</span><span>Atrasadas</span><span>Sem prazo</span><span>Tarefas</span><span />
        </div>
      ) : (
        <div className="rol-colunas">
          <span />
          <span>Tarefa</span>
          {!semFila(por) && ordem('fila', 'Fila')}
          {ordem('prazo', 'Prazo')}
          {!semDono(por) && <span>Responsável</span>}
          <span />
        </div>
      )}
      {grupos ? grupos.map(g => (
        <GrupoTarefas
          key={g.id} grupo={g} aberto={!onToggleGrupo || !fechados.includes(g.id)}
          onAlternar={onToggleGrupo && (() => onToggleGrupo(g.id))}
          excesso={por === 'fila' && g.id === 'agora' ? excesso : undefined}
          atrasadasNoTitulo={atrasadasNoTitulo} verSemana={verSemana}
        >
          {g.linhas.map(linha)}
        </GrupoTarefas>
      )) : rows.map(linha)}
    </section>
  );
}

/** A seta só aparece quando a ordem não é a de sempre: Agora, Próximo, Depois. */
function Ordenar({ coluna, rotulo, sortKey, sortDir, onSort }: {
  coluna: NonNullable<TaskSortKey>; rotulo: string; sortKey: TaskSortKey; sortDir: 'asc' | 'desc';
  onSort: (coluna: NonNullable<TaskSortKey>) => void;
}) {
  const ligada = sortKey === coluna && !(coluna === 'fila' && sortDir === 'asc');
  return (
    <button
      type="button" className="tf-ordenar" aria-pressed={ligada}
      aria-label={`Ordenar por ${rotulo.toLowerCase()}`} onClick={() => onSort(coluna)}
    >
      {rotulo}{ligada && (sortDir === 'asc' ? ' ▲' : ' ▼')}
    </button>
  );
}

// Os controles da linha são dela: o clique não sobe, que abriria o formulário
// por cima da troca de fila ou do prazo.
const parar = (e: SyntheticEvent) => e.stopPropagation();

/**
 * Memo: digitar na busca redesenhava as 180 linhas a cada tecla. O nome é o botão
 * de editar (teclado e leitor de tela); o clique em qualquer ponto da linha faz o
 * mesmo, para o mouse. Selecionando, o clique na linha marca em vez de abrir.
 */
const Linha = memo(function Linha({
  row, por, pessoas, busca, onOpen, onToggleConcluida, onFila, onDono, onPrazo, onStatus,
}: AcoesDaLinha & { row: EnrichedTaskRow; por: PorLista; pessoas: readonly Pessoa[]; busca: string }) {
  const { task: t, normSt, idx, vinculo, dono } = row;
  const encerrada = normSt === 'Concluída' || normSt === 'Cancelada';
  const titulo = t.tarefa || 'sem título';
  const selecao = useSelecao();
  const semAgora = useSemAgora(row);

  // Com o foco no nome, 1 · 2 · 3 movem a fila, como no card do Quadro.
  function aoTeclar(e: KeyboardEvent) {
    parar(e);
    if (encerrada || e.ctrlKey || e.metaKey || e.altKey) return;
    const destino = filaDaTecla(e.key);
    if (!destino || destino === row.fila) return;
    e.preventDefault();
    void onFila(idx, destino);
  }

  return (
    <div
      className="rol-linha tf-linha" data-tarefa-id={t.id} data-encerrada={encerrada || undefined}
      data-marcada={(selecao.ativa && selecao.marcadas.has(t.id)) || undefined}
      onClick={e => (selecao.ativa ? selecao.alternar(t.id, e.shiftKey) : onOpen(idx))}
    >
      {selecao.ativa ? <MarcarTarefa id={t.id} titulo={titulo} /> : (
        <BotaoConcluir row={row} onToggle={onToggleConcluida} />
      )}
      <div className="tf-nome">
        <div className="tf-nome-1">
          <button
            type="button" className="rol-abrir" aria-label={`Editar tarefa: ${titulo}`} title={t.tarefa}
            onClick={e => { parar(e); onOpen(idx); }} onKeyDown={aoTeclar}
          >
            {t.tarefa || '(sem título)'}
          </button>
          <AnexosBadge quantidade={t.anexos?.length ?? 0} />
          {vinculo && <VinculoChip vinculo={vinculo} />}
          <SinaisChips row={row} />
          {/* Por pessoa a coluna sai, e o grupo "Sem dono" precisa de uma saída. */}
          {por === 'responsavel' && <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />}
        </div>
        <Apoio row={row} por={por} busca={busca} encerrada={encerrada} />
      </div>
      <div className="tf-meta">
        {!semFila(por) && <div className="tf-fila" data-fila={encerrada ? undefined : row.fila}><FilaSelect row={row} onFila={onFila} /></div>}
        <div className="tf-prazo"><Prazo row={row} titulo={titulo} encerrada={encerrada} selecionando={selecao.ativa} onPrazo={onPrazo} /></div>
        {!semDono(por) && (
          t.dono_id || encerrada
            ? <div className="tf-dono"><span title={dono}>{dono || '—'}</span></div>
            : (
              <div className="tf-dono" title={dono ? `Sem dono declarado — o texto antigo dizia "${dono}"` : undefined}>
                <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />
              </div>
            )
        )}
      </div>
      {encerrada ? <span /> : (
        <MoveMenu
          options={DESTINOS} currentId={row.fila} onMove={id => { void onFila(idx, id as Fila); }} taskLabel={titulo}
          status={{ atual: normSt, onEscolher: s => onStatus(idx, s) }} semAgora={row.fila === 'agora' ? null : semAgora}
        />
      )}
    </div>
  );
});

/**
 * Sob o nome, UMA linha: há quanto tempo parada, quem aguarda, a frente e o
 * detalhe. Quando a busca casou fora do nome, no lugar dela vai o trecho achado.
 */
function Apoio({ row, por, busca, encerrada }: { row: EnrichedTaskRow; por: PorLista; busca: string; encerrada: boolean }) {
  const { task: t, vinculo, dono, parado } = row;
  const trecho = useMemo(() => trechoDaBusca(busca, t.tarefa, [
    { rotulo: 'Detalhes', texto: t.detalhes },
    { rotulo: 'Observações', texto: t.obs },
    { rotulo: 'Risco', texto: vinculo?.risco },
    { rotulo: 'Iniciativa', texto: vinculo?.iniciativa },
    { rotulo: 'Responsável', texto: dono },
    { rotulo: 'Frente', texto: t.tipo },
    { rotulo: 'Quem aguarda', texto: t.quem_aguarda },
    { rotulo: 'Origem', texto: t.origem },
  ]), [busca, t.tarefa, t.detalhes, t.obs, vinculo?.risco, vinculo?.iniciativa, dono, t.tipo, t.quem_aguarda, t.origem]);
  if (trecho) {
    return (
      <small className="tf-apoio" data-trecho="true">
        <b>{trecho.rotulo}:</b> {trecho.antes}<mark>{trecho.achado}</mark>{trecho.depois}
      </small>
    );
  }
  const aguarda = encerrada ? '' : t.quem_aguarda?.trim();
  const detalhe = t.detalhes?.trim();
  return (
    <small className="tf-apoio">
      {parado && <span title={`Está ${parado.texto} sem mudar de fila`}>{parado.texto}</span>}
      {por === 'semana' && row.fila !== 'agora' && <span>{ROTULO_FILA[row.fila]}</span>}
      {aguarda && <span className="tf-aguarda" title={`Quem aguarda: ${aguarda}`}>Aguarda {aguarda}</span>}
      {por !== 'frente' && t.tipo && <span className="tf-frente">{t.tipo}</span>}
      {detalhe && <span className="tf-detalhe" title={detalhe}>{detalhe}</span>}
    </small>
  );
}

/** A data, que se clica para mudar, e embaixo há quanto venceu ou quanto falta. */
function Prazo({ row, titulo, encerrada, selecionando, onPrazo }: {
  row: EnrichedTaskRow; titulo: string; encerrada: boolean; selecionando: boolean; onPrazo: AoDefinirPrazo;
}) {
  const { task: { prazo }, idx, vinculo, atrasada, venceEmDias } = row;
  if (vinculo?.rotina) return <span className="tf-quieto" title="Controle contínuo, sem prazo">contínuo</span>;
  if (!prazo && encerrada) return <span className="tf-quieto">—</span>;
  return (
    <>
      {/* Selecionando, o clique na data marca a linha, como no resto dela. */}
      {prazo && (encerrada || selecionando)
        ? <span className="tabular">{formatarData(prazo)}</span>
        : <DefinirPrazo idx={idx} titulo={titulo} prazo={prazo} versao={row.task.version} onPrazo={onPrazo} />}
      {prazo && atrasada && <small data-alerta="true">{rotuloAtraso(diasDeAtraso(prazo))}</small>}
      {!atrasada && venceEmDias != null && <small className="tf-vence">{rotuloVencimento(venceEmDias)}</small>}
    </>
  );
}
