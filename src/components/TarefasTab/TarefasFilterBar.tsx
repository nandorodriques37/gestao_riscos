import type { Density } from '../../types';
import type { Situacao } from '../../lib/recorteTarefas';
import { DensityToggle } from '../common/DensityToggle';
import { FiltrosDobraveis } from '../common/FiltrosDobraveis';
import type { KanbanGroupBy, ListGroupBy, TaskView } from '../../lib/uiPrefs';
import type { FiltroVinculo } from './TarefasTab';
import type { OpcaoDono } from '../../lib/agrupamentoDono';
import type { GrupoLista } from './GrupoCabecalho';
import { EtiquetasPessoas, FiltroPessoas } from './FiltroPessoas';

/** Rótulos do recorte por origem. "Livres" e não "Tarefas": desde a unificação
 *  as duas coisas são tarefa, e o que muda é ter ou não risco atrás. */
const VINCULO_OPTIONS: { value: FiltroVinculo; label: string; title: string }[] = [
  { value: 'todas', label: 'Todas', title: 'Tarefas livres e mitigações de risco' },
  { value: 'risco', label: 'De risco', title: 'Só o que mitiga um risco do registro' },
  { value: 'livres', label: 'Livres', title: 'Só o que não está ligado a risco nenhum' },
];

/** A pergunta da aba é "o que falta fazer": Abertas é o padrão. */
const SITUACAO_OPTIONS: { value: Situacao; label: string; title: string }[] = [
  { value: 'abertas', label: 'Abertas', title: 'A fazer e em andamento' },
  { value: 'encerradas', label: 'Encerradas', title: 'Concluídas e canceladas' },
  { value: 'todas', label: 'Todas', title: 'Abertas e encerradas' },
];

const LIST_GROUP_OPTIONS: { value: ListGroupBy; label: string; title: string }[] = [
  { value: 'fila', label: 'Por fila', title: 'Agora, Próximo e Depois, com o mais urgente de cada faixa no topo' },
  { value: 'responsavel', label: 'Por responsável', title: 'Um grupo por pessoa, com as vagas do Agora, atrasadas e risco crítico de cada uma' },
  { value: 'nenhum', label: 'Sem grupo', title: 'Uma lista corrida, na ordem da tabela' },
];

const VIEW_OPTIONS: { value: TaskView; label: string; title: string }[] = [
  { value: 'lista', label: 'Lista', title: 'Tabela com todas as colunas' },
  { value: 'kanban', label: 'Quadro', title: 'Quadro com colunas arrastáveis' },
];

interface TarefasFilterBarProps {
  search: string;
  onSearchChange: (v: string) => void;
  situacao: Situacao;
  onSituacaoChange: (v: Situacao) => void;
  /** Recorte aplicado por um KPI ("Atrasadas"), à vista com × para limpar. */
  recorteKpi: { rotulo: string; limpar: () => void } | null;
  tipoFilter: string;
  onTipoFilterChange: (v: string) => void;
  tipoOptions: string[];
  view: TaskView;
  onViewChange: (v: TaskView) => void;
  groupBy: KanbanGroupBy;
  onGroupByChange: (v: KanbanGroupBy) => void;
  visibleCount: number;
  totalCount: number;
  vinculoFilter: FiltroVinculo;
  onVinculoFilterChange: (v: FiltroVinculo) => void;
  vinculadasCount: number;
  density: Density;
  onDensityChange: (v: Density) => void;
  pessoaOptions: OpcaoDono[];
  pessoaFilter: string[];
  onPessoaFilterChange: (ids: string[]) => void;
  autorId: string | null;
  listGroupBy: ListGroupBy;
  onListGroupByChange: (v: ListGroupBy) => void;
  /** Grupos na tela, para o "Recolher todos / Abrir todos". */
  grupos: GrupoLista[] | null;
  gruposFechados: string[];
  onGruposFechadosChange: (ids: string[]) => void;
}

export function TarefasFilterBar({
  search, onSearchChange,
  situacao, onSituacaoChange, recorteKpi,
  tipoFilter, onTipoFilterChange, tipoOptions,
  view, onViewChange, groupBy, onGroupByChange,
  visibleCount, totalCount,
  vinculoFilter, onVinculoFilterChange, vinculadasCount,
  density, onDensityChange,
  pessoaOptions, pessoaFilter, onPessoaFilterChange, autorId,
  listGroupBy, onListGroupByChange, grupos, gruposFechados, onGruposFechadosChange,
}: TarefasFilterBarProps) {
  const agrupada = view === 'lista' && grupos != null && grupos.length > 0;
  const todosFechados = agrupada && grupos.every(g => gruposFechados.includes(g.id));
  // Recortes ativos, para o selo do botão "Filtros" no celular. Modo de
  // visualização e agrupamento ficam de fora: eles mudam como a lista aparece,
  // não quais linhas entram nela.
  const ativos = (situacao !== 'abertas' ? 1 : 0)
    + (tipoFilter !== 'Todos' ? 1 : 0)
    + (vinculoFilter !== 'todas' ? 1 : 0)
    + (pessoaFilter.length > 0 ? 1 : 0);

  return (
    <FiltrosDobraveis
      ativos={ativos}
      busca={
        <input
          className="search-input"
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          placeholder="Buscar por tarefa, detalhes, responsável, risco…"
        />
      }
      contagem={
        <div className="filter-count">
          {recorteKpi && (
            <ul className="filtro-pessoas-etiquetas" aria-label="Recorte do indicador">
              <li>
                {recorteKpi.rotulo}
                <button type="button" aria-label={`Limpar o recorte ${recorteKpi.rotulo}`} onClick={recorteKpi.limpar}>×</button>
              </li>
            </ul>
          )}
          <EtiquetasPessoas opcoes={pessoaOptions} selecionados={pessoaFilter} onChange={onPessoaFilterChange} />
          {visibleCount} de {totalCount} tarefas
          {agrupada ? (
            <>
              {' · '}
              {listGroupBy === 'fila'
                ? `${grupos.length} ${grupos.length === 1 ? 'faixa' : 'faixas'}`
                : `${grupos.length} ${grupos.length === 1 ? 'pessoa' : 'pessoas'}`} ·{' '}
              <button
                type="button"
                className="filter-count-acao"
                onClick={() => onGruposFechadosChange(todosFechados ? [] : grupos.map(g => g.id))}
              >
                {todosFechados ? 'Abrir todos' : 'Recolher todos'}
              </button>
            </>
          ) : (
            <> · clique {view === 'kanban' ? 'em um card' : 'em uma linha'} para editar</>
          )}
        </div>
      }
    >
      {/* Mesmo segmentado do modo de visualização — o recorte por origem é da
          mesma natureza: uma escolha entre poucas. */}
      <div className="view-toggle" role="group" aria-label="Origem do trabalho">
        {VINCULO_OPTIONS.map(o => (
          <button
            key={o.value}
            className={vinculoFilter === o.value ? 'active' : ''}
            onClick={() => onVinculoFilterChange(o.value)}
            aria-pressed={vinculoFilter === o.value}
            title={o.title}
          >
            {o.label}
            {o.value === 'risco' && vinculadasCount > 0 && (
              <span className="view-toggle-count tabular">{vinculadasCount}</span>
            )}
          </button>
        ))}
      </div>

      <div className="view-toggle" role="group" aria-label="Situação">
        {SITUACAO_OPTIONS.map(o => (
          <button
            key={o.value}
            className={situacao === o.value ? 'active' : ''}
            onClick={() => onSituacaoChange(o.value)}
            aria-pressed={situacao === o.value}
            title={o.title}
          >
            {o.label}
          </button>
        ))}
      </div>
      <FiltroPessoas
        opcoes={pessoaOptions}
        selecionados={pessoaFilter}
        onChange={onPessoaFilterChange}
        autorId={autorId}
      />

      <select
        className="select-filter"
        value={tipoFilter}
        onChange={e => onTipoFilterChange(e.target.value)}
        aria-label="Tipo de tarefa"
      >
        <option value="Todos">Todos os tipos</option>
        {tipoOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
      </select>

      {/* Agrupamento só faz sentido quando há colunas para agrupar. */}
      {view === 'kanban' && (
        <select
          className="select-filter"
          value={groupBy}
          onChange={e => onGroupByChange(e.target.value as KanbanGroupBy)}
          aria-label="Agrupar o quadro por"
        >
          <option value="fila">Agrupar por fila</option>
          <option value="status">Agrupar por status</option>
          <option value="responsavel">Agrupar por responsável</option>
        </select>
      )}

      {/* Agrupar a Lista: segmentado como o modo de visualização, porque é a
          mesma natureza de escolha. O Quadro agrupa pelo select acima. */}
      {view === 'lista' && (
        <div className="view-toggle" role="group" aria-label="Agrupar a lista">
          {LIST_GROUP_OPTIONS.map(o => (
            <button
              key={o.value}
              className={listGroupBy === o.value ? 'active' : ''}
              onClick={() => onListGroupByChange(o.value)}
              aria-pressed={listGroupBy === o.value}
              title={o.title}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}

      <div className="view-toggle" role="group" aria-label="Modo de visualização">
        {VIEW_OPTIONS.map(opt => (
          <button
            key={opt.value}
            className={view === opt.value ? 'active' : ''}
            title={opt.title}
            aria-pressed={view === opt.value}
            onClick={() => onViewChange(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Densidade só na lista, pelo mesmo motivo do agrupamento só no quadro:
          é a tabela que fica mais apertada, e um controle que não faz nada na
          vista aberta é ruído. */}
      {view === 'lista' && <DensityToggle density={density} onChange={onDensityChange} />}
    </FiltrosDobraveis>
  );
}
