// Item de uma página de Anotações que vira tarefa. Regras puras: quem desenha
// o popover, o chip e a lista é a tela; quem decide "pode criar?", "que
// tarefa sai daqui?" e "que estado o chip mostra?" mora aqui, com teste.
import type { Task } from '../types';
import { estaAberta, ehFila, type Fila } from './filaTarefas';
import { normTaskStatus } from './taskCalculations';

/** A fila de quem acabou de capturar uma tarefa: nem já, nem esquecida. */
export const FILA_PADRAO: Fila = 'proximo';

export const ROTULO_FILA: Record<Fila, string> = {
  agora: 'Agora',
  proximo: 'Próximo',
  depois: 'Depois',
};

/** O texto do item vira o título da tarefa; título maior que isto é cortado, não recusado. */
export const MAX_TITULO_TAREFA = 200;

export interface PedidoTarefa {
  texto: string;
  donoId: string;
  prazo: string;
  fila: Fila;
}

export type ErrosPedido = Partial<Record<'dono' | 'prazo' | 'fila', string>>;

const DATA = /^\d{4}-\d{2}-\d{2}$/;

function dataValida(v: string): boolean {
  if (!DATA.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Dono e prazo são obrigatórios: tarefa sem eles é a que ninguém cobra. */
export function validarPedido(p: Pick<PedidoTarefa, 'donoId' | 'prazo' | 'fila'>): ErrosPedido {
  const erros: ErrosPedido = {};
  if (!p.donoId) erros.dono = 'Escolha quem responde por ela.';
  if (!p.prazo) erros.prazo = 'Diga até quando.';
  else if (!dataValida(p.prazo)) erros.prazo = 'Data inválida.';
  if (!ehFila(p.fila)) erros.fila = 'Escolha a fila.';
  return erros;
}

/** Espaço repetido e quebra de linha viram um espaço só; o corte cai no limite do título. */
export function tituloDaTarefa(texto: string): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length > MAX_TITULO_TAREFA ? `${limpo.slice(0, MAX_TITULO_TAREFA - 1).trimEnd()}…` : limpo;
}

/** O corpo do `POST /api/tasks`: só o que a anotação sabe. O resto é o padrão do servidor. */
export function montarTarefa(p: PedidoTarefa): Partial<Task> {
  return { tarefa: tituloDaTarefa(p.texto), fila: p.fila, dono_id: p.donoId, prazo: p.prazo };
}

export type EstadoDoChip = 'carregando' | 'removida' | 'aberta' | 'concluida' | 'cancelada';

/**
 * O que o chip mostra: lido da tarefa de verdade, a cada render — o chip
 * guarda só o id. `carregando` evita dizer "removida" enquanto a lista de
 * tarefas ainda não chegou.
 */
export function estadoDoChip(
  tarefa: { status: string } | undefined,
  carregando: boolean,
): EstadoDoChip {
  if (!tarefa) return carregando ? 'carregando' : 'removida';
  const s = normTaskStatus(tarefa.status);
  if (s === 'Concluída') return 'concluida';
  if (s === 'Cancelada') return 'cancelada';
  return estaAberta(tarefa) ? 'aberta' : 'cancelada';
}

/** "tarefa · Fulano": o primeiro nome, para o chip caber na linha do item. */
export function rotuloDoChip(dono: string): string {
  const primeiro = dono.trim().split(/\s+/)[0] ?? '';
  return primeiro ? `tarefa · ${primeiro}` : 'tarefa';
}
