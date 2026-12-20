import type { Pessoa, StoredTask } from '../types';
import { estaAberta, LIMITE_AGORA, type Fila } from './filaTarefas';
import type { AcaoDoLote } from './tasksApi';

/**
 * Seleção múltipla da aba Tarefas: as regras puras.
 *
 * - `alternarNaSelecao`: clique marca ou desmarca uma; com Shift, marca o
 *   intervalo desde a última clicada (a âncora), na ordem da tela.
 * - `agoraNoLote`: a MESMA conta de `api/_tasksLote.ts`, para a barra
 *   desabilitar "Agora" com o motivo antes de o servidor recusar. O servidor
 *   continua sendo quem decide; esta é só a cortesia de não oferecer.
 * - `resumoDoLote`: a frase do aviso depois que o lote passou.
 */

export function alternarNaSelecao(
  marcadas: ReadonlySet<string>, id: string, ordem: readonly string[], ancora: string | null, intervalo: boolean,
): Set<string> {
  const nova = new Set(marcadas);
  const i = ordem.indexOf(id), j = ancora == null ? -1 : ordem.indexOf(ancora);
  if (intervalo && i >= 0 && j >= 0) {
    const [de, ate] = i < j ? [i, j] : [j, i];
    for (const x of ordem.slice(de, ate + 1)) nova.add(x);
    return nova;
  }
  if (nova.has(id)) nova.delete(id); else nova.add(id);
  return nova;
}

/** Marca todas as `ids`; se já estão todas marcadas, desmarca. */
export function alternarVarias(marcadas: ReadonlySet<string>, ids: readonly string[]): Set<string> {
  const nova = new Set(marcadas);
  const todas = ids.length > 0 && ids.every(id => nova.has(id));
  for (const id of ids) {
    if (todas) nova.delete(id); else nova.add(id);
  }
  return nova;
}

type Tarefa = Pick<StoredTask, 'id' | 'fila' | 'dono_id' | 'status'>;

/**
 * Por que o lote NÃO pode ir para o Agora (ou passar para quem tem o Agora
 * cheio), ou nulo se pode. Só conta quem o lote LEVA para o Agora: tirar de
 * lá e concluir nunca são barrados.
 */
export function agoraNoLote(
  todas: readonly Tarefa[], ids: readonly string[], acao: { fila: Fila } | { dono_id: string },
  pessoas: readonly Pick<Pessoa, 'id' | 'nome'>[],
): string | null {
  const noLote = new Set(ids);
  const marcadas = todas.filter(t => noLote.has(t.id));
  const filaDepois = (t: Tarefa) => ('fila' in acao ? acao.fila : t.fila);
  const donoDepois = (t: Tarefa) => ('dono_id' in acao ? acao.dono_id : t.dono_id);
  const chegam = marcadas.filter(t => estaAberta(t) && filaDepois(t) === 'agora' && (
    ('fila' in acao && t.fila !== 'agora') || ('dono_id' in acao && t.dono_id !== acao.dono_id)
  ));
  const semDono = chegam.filter(t => !donoDepois(t)).length;
  if (semDono > 0) return semDono === 1 ? '1 marcada sem dono' : `${semDono} marcadas sem dono`;
  const donos = [...new Set(chegam.map(t => donoDepois(t) as string))];
  for (const dono of donos) {
    const fora = todas.filter(t => !noLote.has(t.id) && t.dono_id === dono && t.fila === 'agora' && estaAberta(t)).length;
    const dentro = marcadas.filter(t => estaAberta(t) && filaDepois(t) === 'agora' && donoDepois(t) === dono).length;
    const total = fora + dentro;
    if (total > LIMITE_AGORA) {
      const nome = pessoas.find(p => p.id === dono)?.nome.split(' ')[0] ?? 'da pessoa';
      return `Agora de ${nome} ficaria com ${total} de ${LIMITE_AGORA}`;
    }
  }
  return null;
}

const ROTULO_FILA: Record<Fila, string> = { agora: 'Agora', proximo: 'Próximo', depois: 'Depois' };

function dataCurta(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function resumoDoLote(acao: AcaoDoLote, n: number, pessoas: readonly Pick<Pessoa, 'id' | 'nome'>[]): string {
  const tarefas = n === 1 ? '1 tarefa' : `${n} tarefas`;
  const flex = (um: string, varios: string) => (n === 1 ? um : varios);
  if ('fila' in acao) return `${tarefas} ${flex('movida', 'movidas')} para ${ROTULO_FILA[acao.fila]}`;
  if ('dono_id' in acao) {
    const nome = pessoas.find(p => p.id === acao.dono_id)?.nome ?? 'outra pessoa';
    return `${tarefas} ${flex('passada', 'passadas')} para ${nome}`;
  }
  if ('prazo' in acao) return `Prazo ${dataCurta(acao.prazo)} em ${tarefas}`;
  return `${tarefas} ${flex('concluída', 'concluídas')}`;
}
