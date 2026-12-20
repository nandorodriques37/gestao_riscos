import type { EnrichedTaskRow } from '../../lib/taskRows';
import { useSemAgora } from './semAgora';
import type { Pessoa } from '../../types';
import { FILAS, type Fila } from '../../lib/filaTarefas';
import { ROTULO_FILA, ROTULO_SINAL } from '../../lib/filaRotulos';

/** Quem grava a fila e o dono diz se deu certo: a tela só reflete o que o servidor aceitou. */
export type AoMudarFila = (idx: number, fila: Fila) => void | Promise<unknown>;
export type AoDeclararDono = (idx: number, pessoaId: string) => void | Promise<unknown>;

interface FilaSelectProps {
  row: EnrichedTaskRow;
  onFila: AoMudarFila;
}

/**
 * Troca rápida de fila na própria linha. É um `<select>` nativo: teclado,
 * leitor de tela e o seletor do celular vêm de graça.
 *
 * O valor mostrado é SEMPRE o da tarefa, nunca o do último clique. Se o
 * servidor recusar (o Agora da pessoa está cheio, 422), nada na tela mudou e o
 * controle volta sozinho à faixa de antes — a mensagem da recusa vem no aviso
 * de erro de gravação da aba.
 */
export function FilaSelect({ row, onFila }: FilaSelectProps) {
  const semAgora = useSemAgora(row);
  const titulo = row.task.tarefa || 'sem título';
  if (row.normSt === 'Concluída' || row.normSt === 'Cancelada') {
    return <span className="fila-encerrada" title="Encerrada — fora da fila">—</span>;
  }
  return (
    <select
      className="fila-select"
      data-fila={row.fila}
      value={row.fila}
      aria-label={`Fila de: ${titulo}`}
      // A linha inteira abre o modal; o controle é só dele.
      onClick={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
      onChange={e => { void onFila(row.idx, e.target.value as Fila); }}
    >
      {/* O Agora que vai ser recusado nem se oferece: a opção fica desabilitada
          e diz o motivo, em vez de o servidor responder 422 depois. */}
      {FILAS.map(f => (
        <option key={f} value={f} disabled={f === 'agora' && semAgora != null}>
          {f === 'agora' && semAgora ? `${ROTULO_FILA[f]} — ${semAgora}` : ROTULO_FILA[f]}
        </option>
      ))}
    </select>
  );
}

interface DeclararDonoProps {
  row: EnrichedTaskRow;
  pessoas: readonly Pessoa[];
  onDono: AoDeclararDono;
}

/**
 * "Declarar dono" para a tarefa aberta sem dono. Tarefa sem dono não entra no
 * Agora (o servidor recusa), então o caminho para tirá-la do limbo tem de estar
 * na própria linha, a um clique — sem abrir o formulário inteiro.
 */
export function DeclararDono({ row, pessoas, onDono }: DeclararDonoProps) {
  if (row.task.dono_id || row.normSt === 'Concluída' || row.normSt === 'Cancelada') return null;
  const titulo = row.task.tarefa || 'sem título';
  return (
    <select
      className="declarar-dono"
      value=""
      aria-label={`Declarar dono de: ${titulo}`}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
      onChange={e => { if (e.target.value) void onDono(row.idx, e.target.value); }}
    >
      <option value="">Declarar dono</option>
      {pessoas.filter(p => p.ativo).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </select>
  );
}

/**
 * Sinal de risco crítico. Atrasada e "vence em N d" moram em `PrazoCell`, ao
 * lado da data; este é o que não tem onde morar além da própria linha. O texto
 * acompanha o ponto de criticidade: a cor nunca identifica sozinha.
 */
export function SinaisChips({ row }: { row: EnrichedTaskRow }) {
  if (!row.sinais.includes('risco_critico')) return null;
  return (
    <span className="tier-chip" data-tier="critico" title="Mitiga um risco de criticidade crítica">
      <span className="tier-dot" />
      {ROTULO_SINAL.risco_critico}
    </span>
  );
}

/**
 * "há 12 dias" sob a fila, quando a tarefa passou do normal dela
 * (`tempoParado`). Curto na célula; a frase inteira no nome acessível.
 */
export function ParadoNaFila({ row }: { row: EnrichedTaskRow }) {
  if (!row.parado) return null;
  return (
    <span className="fila-parado tabular" title={`Está ${row.parado.texto} sem mudar de fila`}>
      <span aria-hidden="true">há {row.parado.dias} dias</span>
      <span className="sr-only">{row.parado.texto}</span>
    </span>
  );
}
