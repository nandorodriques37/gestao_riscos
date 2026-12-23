import type { Density } from '../../types';
import type { OpcaoDono } from '../../lib/agrupamentoDono';
import { naPilula, type PilulaTarefas } from '../../lib/recorteTarefas';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import type { KanbanGroupBy, ListGroupBy, TaskView } from '../../lib/uiPrefs';
import { useEstreito } from '../../hooks/useEstreito';
import { BarraDeLista } from '../common/BarraDeLista';
import { FiltroPessoas } from './FiltroPessoas';

/**
 * De onde o trabalho veio. "Livres" e não "Tarefas": desde a unificação as duas
 * coisas são tarefa, e o que muda é ter ou não um risco atrás.
 */
export type Origem = 'todas' | 'risco' | 'livres';

/** Uma pergunta por pílula. As de falta contam só o que está aberto, como o título. */
const PILULAS: readonly { id: PilulaTarefas; rotulo: string; ajuda: string }[] = [
  { id: 'abertas', rotulo: 'Abertas', ajuda: 'A fazer e em andamento' },
  { id: 'atrasadas', rotulo: 'Atrasadas', ajuda: 'Abertas com o prazo vencido' },
  { id: 'semDono', rotulo: 'Sem dono', ajuda: 'Abertas que ninguém responde' },
  { id: 'semPrazo', rotulo: 'Sem prazo', ajuda: 'Abertas sem data combinada' },
  { id: 'minhas', rotulo: 'Minhas', ajuda: 'As suas, abertas' },
  { id: 'encerradas', rotulo: 'Encerradas', ajuda: 'Concluídas e canceladas' },
  { id: 'todas', rotulo: 'Todas', ajuda: 'Abertas e encerradas' },
];

export interface BarraTarefasProps {
  view: TaskView;
  /** O que passa pela busca e pelos filtros: a pílula conta sobre isto, nunca sobre ela mesma. */
  base: readonly EnrichedTaskRow[];
  /** Ficha de quem usa o app. Sem ela não há "Minhas". */
  autorId: string | null;
  pilula: PilulaTarefas;
  onPilula: (p: PilulaTarefas) => void;
  busca: string;
  onBusca: (texto: string) => void;
  pessoas: string[];
  opcoesPessoas: OpcaoDono[];
  onPessoas: (ids: string[]) => void;
  frente: string;
  frentes: readonly string[];
  onFrente: (frente: string) => void;
  origem: Origem;
  onOrigem: (origem: Origem) => void;
  density: Density;
  onDensity: (d: Density) => void;
  porLista: ListGroupBy;
  onPorLista: (g: ListGroupBy) => void;
  porQuadro: KanbanGroupBy;
  onPorQuadro: (g: KanbanGroupBy) => void;
  /** "50 de 233". */
  contagem: string;
  /** Ausente = não há grupo para recolher. */
  recolher?: { todosFechados: boolean; onAlternar: () => void };
  selecionando: boolean;
  onSelecionar: () => void;
  onLimpar: () => void;
}

/** A barra da Lista, do Quadro e da Planilha: só o que recorta e como ler. */
export function BarraTarefas({
  view, base, autorId, pilula, onPilula, busca, onBusca, pessoas, opcoesPessoas, onPessoas,
  frente, frentes, onFrente, origem, onOrigem, density, onDensity, porLista, onPorLista, porQuadro, onPorQuadro,
  contagem, recolher, selecionando, onSelecionar, onLimpar,
}: BarraTarefasProps) {
  const estreito = useEstreito();
  return (
    <BarraDeLista
      chave="tarefas.filtros"
      rotulo="Recorte das tarefas"
      pilulas={PILULAS.filter(p => p.id !== 'minhas' || autorId != null)
        .map(p => ({ ...p, n: base.filter(r => naPilula(r, p.id, autorId)).length }))}
      ativa={pilula}
      onPilula={onPilula}
      busca={{ rotulo: 'Buscar tarefas', dica: 'Buscar tarefa', valor: busca, onMudar: onBusca }}
      ativos={[pessoas.length > 0, frente !== 'Todos', origem !== 'todas'].filter(Boolean).length}
      onLimpar={onLimpar}
      filtros={(
        <>
          <FiltroPessoas opcoes={opcoesPessoas} selecionados={pessoas} onChange={onPessoas} />
          <label>
            Frente
            <select className="select-filter" value={frente} onChange={e => onFrente(e.target.value)}>
              <option value="Todos">Todas as frentes</option>
              {frentes.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label>
            Origem
            <select className="select-filter" value={origem} onChange={e => onOrigem(e.target.value as Origem)}>
              <option value="todas">Todas</option>
              <option value="risco">De risco</option>
              <option value="livres">Livres</option>
            </select>
          </label>
          {view === 'lista' && (
            <label>
              Linhas
              <select className="select-filter" value={density} onChange={e => onDensity(e.target.value as Density)}>
                <option value="comfortable">Confortáveis</option>
                <option value="compact">Compactas</option>
              </select>
            </label>
          )}
        </>
      )}
    >
      {/* Na Planilha a contagem mora no pé da grade, e cada coluna tem a própria ordem. */}
      {view !== 'planilha' && (fecharFiltros => (
        <div className="rol-barra-2">
          <span className="rol-conta">
            <span role="status">{contagem}</span>
            {recolher && (
              <span className="tf-recolher">
                {' · '}
                <button type="button" className="link-ini" onClick={recolher.onAlternar}>
                  {recolher.todosFechados ? 'Abrir todos' : 'Recolher todos'}
                </button>
              </span>
            )}
          </span>
          <span className="rol-controles">
            {view === 'kanban' ? (
              <label>
                Agrupar
                <select
                  className="select-filter" aria-label="Agrupar o quadro por"
                  value={porQuadro} onChange={e => onPorQuadro(e.target.value as KanbanGroupBy)}
                >
                  <option value="fila">Fila</option>
                  <option value="status">Status</option>
                  <option value="responsavel">Responsável</option>
                  <option value="frente">Frente</option>
                </select>
              </label>
            ) : (
              <>
                <label>
                  Agrupar
                  <select
                    className="select-filter" aria-label="Agrupar a lista"
                    value={porLista} onChange={e => onPorLista(e.target.value as ListGroupBy)}
                  >
                    <option value="fila">Fila</option>
                    <option value="responsavel">Responsável</option>
                    <option value="frente">Frente</option>
                    <option value="nenhum">Sem grupo</option>
                  </select>
                </label>
                <button
                  type="button" className="btn btn-ghost" aria-pressed={selecionando}
                  onClick={() => {
                    // No celular o painel aberto deixava uma tarefa e meia à vista.
                    if (estreito && !selecionando) fecharFiltros();
                    onSelecionar();
                  }}
                >
                  {selecionando ? 'Sair da seleção' : 'Selecionar'}
                </button>
              </>
            )}
          </span>
        </div>
      ))}
    </BarraDeLista>
  );
}
