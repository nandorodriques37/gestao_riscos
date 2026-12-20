import type { TaskSortKey } from '../../types';

export interface TaskColumnDef {
  id: string;
  label: string;
  width: number;
  sortKey?: TaskSortKey;
}

/**
 * A linha responde "o quê, de quem, para quando, o que falta" — e nada mais.
 *
 * - O ESTADO não tem coluna: é o glifo do botão de concluir, na frente
 *   (`GlifoEstadoTarefa`: vazio, meio, check, triângulo de atrasada). A coluna
 *   Status repetia em palavra o que o botão já dizia em forma.
 * - O TIPO é a sobrelinha pequena do título, não uma coluna de 100px que
 *   cortava "Melhoria de proc…".
 * - Excluir mora no modal: um × em cada linha era o botão mais perigoso da
 *   tela a 8px do de concluir.
 * - Detalhes aparecem numa linha sob o título; Observações ficam só no modal.
 */
export const TASK_COLUMNS: TaskColumnDef[] = [
  { id: '_done', label: '', width: 48 },
  { id: 'tarefa', label: 'Tarefa', width: 440 },
  // A fila é também o controle de troca rápida.
  { id: 'fila', label: 'Fila', width: 116, sortKey: 'fila' },
  // Cabe a data e o selo "vence em N d", ou o "definir prazo →".
  { id: 'prazo', label: 'Prazo', width: 148, sortKey: 'prazo' },
  { id: 'responsavel', label: 'Responsável', width: 168 },
];
