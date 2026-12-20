import type { Task } from '../types';

/**
 * Criação de tarefa por rascunho: o modal abre com isto e só vira linha no
 * banco quando a pessoa confirma. Criar a linha vazia ao clicar em "Adicionar"
 * deixava lixo para trás sempre que o modal era fechado sem preencher (181
 * tarefas, uma sem título).
 */
export const TAREFA_EM_BRANCO: Task = {
  tipo: '', tarefa: '', detalhes: '',
  status: '', responsavel: '', obs: '', prazo: null, fila: 'depois', dono_id: null,
  quem_aguarda: '', origem: '',
};

export type CampoDaNovaTarefa = 'tarefa' | 'dono' | 'prazo';

export type ErrosDaNovaTarefa = Partial<Record<CampoDaNovaTarefa, string>>;

/**
 * Valida o rascunho de uma tarefa NOVA, campo a campo, em português.
 *
 * Tarefa livre exige título, dono e prazo: sem dono ninguém responde (e o
 * Agora recusa), sem prazo ela nunca atrasa nem vence. `isenta` dispensa dono
 * e prazo — mitigação nasce no plano de ação do risco, que tem as próprias
 * regras, e a rotina é controle contínuo, sem prazo por definição.
 */
export function validarNovaTarefa(
  draft: Pick<Task, 'tarefa' | 'prazo'>,
  donoNome: string,
  opcoes: { rotina?: boolean; vinculada?: boolean } = {},
): ErrosDaNovaTarefa {
  const erros: ErrosDaNovaTarefa = {};
  if (!draft.tarefa.trim()) erros.tarefa = 'Diga o que precisa ser feito.';
  if (opcoes.vinculada) return erros;
  if (!donoNome.trim()) erros.dono = 'Escolha quem responde por esta tarefa.';
  if (!opcoes.rotina && !draft.prazo) erros.prazo = 'Defina o prazo combinado.';
  return erros;
}

export function temErros(erros: ErrosDaNovaTarefa): boolean {
  return Object.keys(erros).length > 0;
}
