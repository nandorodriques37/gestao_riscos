import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Pessoa, Task } from '../../types';
import { TASK_STATUSES } from '../../types';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import {
  COLUNAS_PLANILHA, editavel, encerrada, patchDaCelula, proximaOrdem, textoDaCelula, valorDoEditor,
  type ColunaPlanilha, type DefColuna, type FiltrosPlanilha, type OrdemPlanilha,
} from '../../lib/planilhaTarefas';
import { FILAS } from '../../lib/filaTarefas';
import { ROTULO_FILA } from '../../lib/filaRotulos';
import { readColWidths, writePref } from '../../lib/uiPrefs';
import { useEstreito } from '../../hooks/useEstreito';
import { useSobraDaJanela } from '../../hooks/useSobraDaJanela';
import { EmptyState } from '../common/EmptyState';
import { BotaoConcluir } from './BotaoConcluir';
import { PrazoCell } from './PrazoCell';
import { VinculoChip } from './VinculoChip';
import { useSemAgora } from './semAgora';
import { FiltroColuna } from './FiltroColuna';
import { NovaLinhaPlanilha, type CriarNaPlanilha } from './NovaLinhaPlanilha';

const LARGURAS_KEY = 'riskMatrix.tasks.planilha.colWidths.v1';
const LARGURA_MIN = 72;
const TAREFA_ESTREITA = 196;

export type SalvarCelula = (id: string, patch: Partial<Task>) => Promise<boolean>;

interface TarefasPlanilhaProps {
  /** As linhas da tela: recorte da aba, filtro por coluna e ordem já aplicados. */
  linhas: EnrichedTaskRow[];
  /** O recorte da aba sem o filtro por coluna — de onde saem as opções do filtro. */
  base: EnrichedTaskRow[];
  filtros: FiltrosPlanilha;
  onFiltros: (f: FiltrosPlanilha) => void;
  ordem: OrdemPlanilha | null;
  onOrdem: (o: OrdemPlanilha | null) => void;
  pessoas: readonly Pessoa[];
  onSalvar: SalvarCelula;
  onAbrir: (idx: number) => void;
  /** Conclui ou reabre, com o mesmo "Desfazer" da Lista. */
  onConcluir: (idx: number) => void;
  onCriar: CriarNaPlanilha;
  autorId: string | null;
  frentes: string[];
  /** "50 de 233", no pé da grade. */
  contagem: string;
  emptyMessage?: string;
  emptyHint?: string;
}

interface Celula { r: number; c: number }
type Fim = 'enter' | 'tab' | 'shiftTab' | 'esc' | 'blur' | 'escolha';

function startResize(e: React.MouseEvent, id: string, inicio: number, mudar: (id: string, w: number) => void) {
  e.preventDefault();
  e.stopPropagation();
  const x0 = e.clientX;
  const mover = (ev: MouseEvent) => mudar(id, Math.max(LARGURA_MIN, inicio + ev.clientX - x0));
  const soltar = () => {
    window.removeEventListener('mousemove', mover);
    window.removeEventListener('mouseup', soltar);
    document.body.style.userSelect = '';
  };
  document.body.style.userSelect = 'none';
  window.addEventListener('mousemove', mover);
  window.addEventListener('mouseup', soltar);
}

/**
 * Modo Planilha: a lista inteira numa grade plana, com as colunas da planilha
 * de pendências. Cada célula edita no lugar e grava pelo mesmo PATCH da Lista
 * (`gravarJa`: versão, 409, recusa do Agora) — a célula recusada fica marcada.
 */
export function TarefasPlanilha({
  linhas, base, filtros, onFiltros, ordem, onOrdem, pessoas, onSalvar, onAbrir, onConcluir, onCriar, autorId, frentes,
  contagem, emptyMessage, emptyHint,
}: TarefasPlanilhaProps) {
  const [larguras, setLarguras] = useState(() => readColWidths(LARGURAS_KEY));
  const [ativa, setAtiva] = useState<Celula>({ r: 0, c: 1 });
  const [editando, setEditando] = useState<{ id: string; col: ColunaPlanilha; inicial?: string } | null>(null);
  const [salvando, setSalvando] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [recusadas, setRecusadas] = useState<ReadonlySet<string>>(() => new Set());
  const gradeRef = useRef<HTMLDivElement>(null);
  const peRef = useRef<HTMLDivElement>(null);
  const focar = useRef(false);

  // Larguras gravadas com atraso: arrastar a borda dispara dezenas por segundo.
  useEffect(() => {
    const id = setTimeout(() => writePref(LARGURAS_KEY, larguras), 300);
    return () => clearTimeout(id);
  }, [larguras]);

  // A grade rola dentro de si (cabeçalho e Tarefa fixos) e ocupa o que sobra da
  // janela, já com o pé à vista.
  useSobraDaJanela(gradeRef, '--planilha-offset', peRef);

  // Célula ativa fora da tela (filtro, linha que sumiu): volta para dentro.
  const r = Math.min(ativa.r, Math.max(0, linhas.length - 1));
  const c = Math.min(ativa.c, COLUNAS_PLANILHA.length - 1);

  useEffect(() => {
    if (!focar.current || editando) return;
    focar.current = false;
    gradeRef.current?.querySelector<HTMLElement>(`td[data-r="${r}"][data-c="${c}"]`)?.focus();
  });

  function irPara(nr: number, nc: number, foco = true) {
    const rr = Math.max(0, Math.min(linhas.length - 1, nr));
    const cc = Math.max(0, Math.min(COLUNAS_PLANILHA.length - 1, nc));
    setAtiva({ r: rr, c: cc });
    if (foco) focar.current = true;
  }

  function comecar(ri: number, ci: number, inicial?: string) {
    const row = linhas[ri];
    const col = COLUNAS_PLANILHA[ci];
    if (!row || !col || !editavel(row, col)) return;
    setAtiva({ r: ri, c: ci });
    setEditando({ id: row.task.id, col: col.id, inicial });
  }

  async function gravar(row: EnrichedTaskRow, col: ColunaPlanilha, valor: string) {
    const patch = patchDaCelula(row, col, valor);
    if (!patch) return;
    const chave = `${row.task.id}:${col}`;
    setSalvando(m => new Map(m).set(chave, valor));
    const ok = await onSalvar(row.task.id, patch);
    setSalvando(m => { const n = new Map(m); n.delete(chave); return n; });
    setRecusadas(s => {
      const n = new Set(s);
      if (ok) n.delete(chave); else n.add(chave);
      return n;
    });
  }

  function terminar(row: EnrichedTaskRow, col: ColunaPlanilha, fim: Fim, valor: string) {
    setEditando(null);
    if (fim !== 'esc') void gravar(row, col, valor);
    if (fim === 'blur') return;
    if (fim === 'enter') irPara(r + 1, c);
    else if (fim === 'tab') irPara(r, c + 1);
    else if (fim === 'shiftTab') irPara(r, c - 1);
    else irPara(r, c);
  }

  function onTecla(e: KeyboardEvent<HTMLTableElement>) {
    if (editando) return;
    const alvo = e.target as HTMLElement;
    // Botões e links de dentro da célula ficam com o próprio Enter.
    if (alvo.tagName !== 'TD') return;
    const passos: Record<string, [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    };
    if (passos[e.key]) {
      e.preventDefault();
      irPara(r + passos[e.key][0], c + passos[e.key][1]);
      return;
    }
    if (e.key === 'Home') { e.preventDefault(); irPara(e.ctrlKey ? 0 : r, 0); return; }
    if (e.key === 'End') { e.preventDefault(); irPara(e.ctrlKey ? linhas.length - 1 : r, COLUNAS_PLANILHA.length - 1); return; }
    if (e.key === 'PageDown') { e.preventDefault(); irPara(r + 10, c); return; }
    if (e.key === 'PageUp') { e.preventDefault(); irPara(r - 10, c); return; }
    if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      comecar(r, c);
      return;
    }
    if (e.key === 'Tab') return;
    // Digitar numa célula de texto começa a escrever por cima, como numa planilha.
    const col = COLUNAS_PLANILHA[c];
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey
      && (col.editor === 'texto' || col.editor === 'textoLongo')) {
      e.preventDefault();
      comecar(r, c, e.key);
    }
  }

  function mudarLargura(id: string, w: number) {
    setLarguras(prev => ({ ...prev, [id]: w }));
  }

  // No celular a Tarefa, presa à esquerda, não pode tomar 2/3 da tela.
  const estreita = useEstreito();
  const largura = (col: DefColuna) => (estreita && col.id === 'tarefa'
    ? Math.min(TAREFA_ESTREITA, larguras[col.id] ?? col.largura)
    : larguras[col.id] ?? col.largura);
  const total = COLUNAS_PLANILHA.reduce((s, col) => s + largura(col), 0);
  const vazia = linhas.length === 0;

  return (
    <div className="planilha">
      <div className="planilha-grade" ref={gradeRef}>
        <table
          className="planilha-tabela"
          role="grid"
          aria-label="Tarefas em planilha"
          aria-rowcount={linhas.length + 1}
          style={{ width: `${total}px` } as CSSProperties}
          onKeyDown={onTecla}
        >
          <colgroup>
            {COLUNAS_PLANILHA.map(col => <col key={col.id} style={{ width: `${largura(col)}px` }} />)}
          </colgroup>
          <thead>
            <tr>
              {COLUNAS_PLANILHA.map(col => {
                const ordenada = ordem?.col === col.id;
                const seta = ordenada ? (ordem.dir === 'asc' ? ' ▲' : ' ▼') : '';
                return (
                  <th
                    key={col.id}
                    data-col={col.id}
                    scope="col"
                    aria-sort={ordenada ? (ordem.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <div className="planilha-th">
                      <button
                        type="button"
                        className="planilha-ordenar"
                        onClick={() => onOrdem(proximaOrdem(ordem, col.id))}
                        title={ordenada && ordem.dir === 'desc' ? 'Voltar à ordem por frente e prazo' : 'Ordenar'}
                      >
                        {col.rotulo}{seta}
                      </button>
                      {col.filtravel && (
                        <FiltroColuna
                          coluna={col}
                          base={base}
                          filtros={filtros}
                          onFiltros={onFiltros}
                        />
                      )}
                    </div>
                    <div
                      className="col-grip"
                      aria-hidden="true"
                      onMouseDown={e => startResize(e, col.id, largura(col), mudarLargura)}
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {linhas.map((row, ri) => (
              <tr key={row.task.id} data-tarefa-id={row.task.id} aria-rowindex={ri + 2} data-encerrada={encerrada(row) || undefined}>
                {COLUNAS_PLANILHA.map((col, ci) => {
                  const chave = `${row.task.id}:${col.id}`;
                  const emEdicao = editando?.id === row.task.id && editando.col === col.id;
                  const ehAtiva = ri === r && ci === c;
                  const pode = editavel(row, col);
                  return (
                    <td
                      key={col.id}
                      data-r={ri}
                      data-c={ci}
                      data-col={col.id}
                      tabIndex={ehAtiva ? 0 : -1}
                      aria-readonly={!pode || undefined}
                      aria-selected={ehAtiva}
                      data-editando={emEdicao || undefined}
                      data-salvando={salvando.has(chave) || undefined}
                      data-recusada-celula={recusadas.has(chave) || undefined}
                      title={recusadas.has(chave) ? 'O servidor não gravou esta célula. Veja o aviso na base da tela.' : undefined}
                      onFocus={() => { if (!ehAtiva) setAtiva({ r: ri, c: ci }); }}
                      onClick={() => {
                        if (emEdicao) return;
                        if (pode) comecar(ri, ci);
                        else setAtiva({ r: ri, c: ci });
                      }}
                    >
                      {emEdicao ? (
                        <Editor
                          row={row}
                          col={col}
                          inicial={editando.inicial}
                          pessoas={pessoas}
                          onFim={(fim, valor) => terminar(row, col.id, fim, valor)}
                        />
                      ) : (
                        <Conteudo
                          row={row} col={col.id} pendente={salvando.get(chave)} ativa={ehAtiva} onAbrir={onAbrir}
                          // Em "Abertas" a linha sai da tela: o foco fica na grade.
                          onConcluir={idx => { onConcluir(idx); irPara(ri, ci); }}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <datalist id="planilha-frentes">
        {frentes.map(f => <option key={f} value={f} />)}
      </datalist>
      {vazia && emptyMessage && <EmptyState message={emptyMessage} hint={emptyHint} />}
      <div className="planilha-pe links-curtos" ref={peRef}>
        <NovaLinhaPlanilha pessoas={pessoas} autorId={autorId} frentes={frentes} onCriar={onCriar} />
        <span className="planilha-ao-lado">Ao lado: Quem aguarda, Origem, Observações e Risco</span>
        <span className="tabular" role="status">{contagem}</span>
      </div>
    </div>
  );
}

function Conteudo({ row, col, pendente, ativa, onAbrir, onConcluir }: {
  row: EnrichedTaskRow;
  col: ColunaPlanilha;
  /** Valor a caminho do servidor: a célula já mostra o que se escreveu. */
  pendente?: string;
  /** Os botões de dentro só entram no Tab com a célula ativa. */
  ativa: boolean;
  onAbrir: (idx: number) => void;
  onConcluir: (idx: number) => void;
}) {
  const texto = pendente ?? textoDaCelula(row, col);
  switch (col) {
    case 'tarefa':
      return (
        <div className="planilha-tarefa">
          <BotaoConcluir row={row} onToggle={onConcluir} tabIndex={ativa ? 0 : -1} />
          <span className="planilha-texto" title={texto}>{texto || <span className="planilha-vazio">Sem título</span>}</span>
          <button
            type="button"
            tabIndex={ativa ? 0 : -1}
            className="planilha-abrir"
            aria-label={`Abrir detalhes: ${row.task.tarefa || 'tarefa sem título'}`}
            title="Abrir detalhes (anexos, vínculo, excluir)"
            onClick={e => { e.stopPropagation(); onAbrir(row.idx); }}
          >
            ↗
          </button>
        </div>
      );
    case 'prazo':
      if (pendente != null) return <span className="tabular">{pendente ? pendente.split('-').reverse().join('/') : '—'}</span>;
      return <PrazoCell prazo={row.task.prazo} atrasada={row.atrasada} rotina={row.vinculo?.rotina ?? row.task.triagem === 'rotina'} encerrada={encerrada(row)} venceEm={row.venceEmDias} />;
    case 'fila':
      if (encerrada(row)) return <span className="planilha-vazio" title="Encerrada — fora da fila">—</span>;
      return <span className="tf-fila" data-fila={row.fila}>{ROTULO_FILA[row.fila]}</span>;
    case 'status':
      return <span className="planilha-pill" data-status={row.normSt}>{row.normSt}</span>;
    case 'responsavel':
      if (!row.task.dono_id) {
        return <span className="planilha-sem-dono">{encerrada(row) ? '—' : 'Sem dono'}</span>;
      }
      return <span className="planilha-texto" title={row.dono}>{row.dono}</span>;
    case 'risco':
      return row.vinculo ? <VinculoChip vinculo={row.vinculo} /> : <span className="planilha-vazio">—</span>;
    default:
      return texto
        ? <span className="planilha-texto" title={texto}>{texto}</span>
        : <span className="planilha-vazio" aria-hidden="true" />;
  }
}

interface EditorProps {
  row: EnrichedTaskRow;
  col: DefColuna;
  inicial?: string;
  pessoas: readonly Pessoa[];
  onFim: (fim: Fim, valor: string) => void;
}

/**
 * O editor da célula. Enter grava e desce; Tab grava e anda (Shift+Tab volta);
 * Esc desiste; sair da célula grava. No texto longo, Shift+Enter quebra a linha.
 */
function Editor({ row, col, inicial, pessoas, onFim }: EditorProps) {
  const [valor, setValor] = useState(inicial ?? valorDoEditor(row, col.id));
  const feito = useRef(false);
  const semAgora = useSemAgora(row);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>(null);

  useLayoutEffect(() => {
    const el: HTMLElement | null = ref.current;
    if (!el) return;
    el.focus();
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')) {
      const fim = el.value.length;
      el.setSelectionRange(fim, fim);
    }
    // Lista na hora, sem um segundo clique (Chrome e Edge; os outros ignoram).
    if (el instanceof HTMLSelectElement) {
      try { (el as unknown as { showPicker?: () => void }).showPicker?.(); } catch { /* sem gesto: fica fechado */ }
    }
  }, []);

  function fim(f: Fim, v = valor) {
    if (feito.current) return;
    feito.current = true;
    onFim(f, v);
  }

  function teclas(e: KeyboardEvent<HTMLElement>, multilinha: boolean) {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); fim('esc'); return; }
    if (e.key === 'Tab') { e.preventDefault(); fim(e.shiftKey ? 'shiftTab' : 'tab'); return; }
    if (e.key === 'Enter' && !(multilinha && (e.shiftKey || e.altKey))) { e.preventDefault(); fim('enter'); }
  }

  const rotulo = `${col.rotulo} de: ${row.task.tarefa || 'tarefa sem título'}`;
  const comum = {
    'aria-label': rotulo,
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    onBlur: () => fim('blur'),
  };

  if (col.editor === 'textoLongo') {
    return (
      <textarea
        ref={ref}
        className="planilha-editor"
        rows={Math.min(8, Math.max(3, valor.split('\n').length + 1))}
        value={valor}
        onChange={e => setValor(e.target.value)}
        onKeyDown={e => teclas(e, true)}
        {...comum}
      />
    );
  }
  if (col.editor === 'texto') {
    return (
      <input
        ref={ref}
        type="text"
        className="planilha-editor"
        value={valor}
        list={col.id === 'frente' ? 'planilha-frentes' : undefined}
        onChange={e => setValor(e.target.value)}
        onKeyDown={e => teclas(e, false)}
        {...comum}
      />
    );
  }
  if (col.editor === 'data') {
    return (
      <input
        ref={ref}
        type="date"
        className="planilha-editor"
        value={valor}
        onChange={e => setValor(e.target.value)}
        onKeyDown={e => teclas(e, false)}
        {...comum}
      />
    );
  }

  // Seleção: escolher grava na hora, como o select da Lista.
  const escolher = (v: string) => { setValor(v); fim('escolha', v); };
  const teclasSelect = (e: KeyboardEvent<HTMLSelectElement>) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); fim('esc'); }
    if (e.key === 'Tab') { e.preventDefault(); fim(e.shiftKey ? 'shiftTab' : 'tab'); }
  };

  if (col.editor === 'fila') {
    return (
      <select ref={ref} className="planilha-editor" value={valor} onChange={e => escolher(e.target.value)} onKeyDown={teclasSelect} {...comum}>
        {FILAS.map(f => (
          <option key={f} value={f} disabled={f === 'agora' && f !== row.fila && semAgora != null}>
            {f === 'agora' && f !== row.fila && semAgora ? `${ROTULO_FILA[f]} — ${semAgora}` : ROTULO_FILA[f]}
          </option>
        ))}
      </select>
    );
  }
  if (col.editor === 'status') {
    return (
      <select ref={ref} className="planilha-editor" value={valor} onChange={e => escolher(e.target.value)} onKeyDown={teclasSelect} {...comum}>
        {TASK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
    );
  }
  // Dono: o cadastro ativo, mais a pessoa de hoje se ela saiu do cadastro.
  const opcoes = pessoas.filter(p => p.ativo || p.id === row.task.dono_id);
  return (
    <select ref={ref} className="planilha-editor" value={valor} onChange={e => escolher(e.target.value)} onKeyDown={teclasSelect} {...comum}>
      {!row.task.dono_id && <option value="">Escolher dono</option>}
      {opcoes.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </select>
  );
}
