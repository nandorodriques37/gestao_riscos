import type { TaskSortKey } from '../../types';

export interface TaskColumnDef {
  id: string;
  label: string;
  width: number;
  sortKey?: TaskSortKey;
}

export const TASK_COLUMNS: TaskColumnDef[] = [
  { id: 'tipo', label: 'Tipo', width: 100 },
  { id: 'tarefa', label: 'Tarefa', width: 300 },
  // Detalhes ficam só no modal de edição, como já era no cartão do celular: o
  // que se escaneia na lista é a fila, e colunas a mais só alongam o scroll
  // horizontal. A fila é também o controle de troca rápida.
  { id: 'fila', label: 'Fila', width: 128, sortKey: 'fila' },
  { id: 'status', label: 'Status', width: 140 },
  // Prazo nasceu com a unificação: a mitigação sempre teve data combinada, a
  // tarefa livre não tinha onde guardar uma.
  // 132px: cabe a data e o selo "vence em N d" sem cortar ("vence er").
  { id: 'prazo', label: 'Prazo', width: 132, sortKey: 'prazo' },
  { id: 'responsavel', label: 'Responsável', width: 140 },
  // "Observações" fica só no modal de edição: é texto longo, raramente legível
  // na largura de uma coluna, e alongava o scroll horizontal da tabela.
  { id: '_done', label: '', width: 40 },
  { id: '_del', label: '', width: 36 },
];
