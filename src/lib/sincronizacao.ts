import type { SaveStatus } from '../hooks/useStoredCollection';

export interface EstadoSync {
  state: 'idle' | 'saving' | 'error';
  label: string;
}

interface EntradaSync {
  /** Alguma coleção tem mensagem de erro na tela. */
  comErro: boolean;
  carregando: boolean;
  gravacoes: SaveStatus[];
  /** Ainda há gravação na fila, esperando para subir. */
  pendente: boolean;
}

/**
 * O que o cabeçalho diz da gravação, igual em todas as abas.
 *
 * Recusa ou conflito já dispensado não é falha: o servidor disse não, a tela
 * voltou ao que ele tem e nada ficou na fila. O estado por registro continua
 * em 'error' até a próxima gravação dele, e sozinho deixaria o cabeçalho em
 * alarme para sempre.
 */
export function estadoDaSincronizacao({ comErro, carregando, gravacoes, pendente }: EntradaSync): EstadoSync {
  if (comErro || (pendente && gravacoes.includes('error'))) return { state: 'error', label: 'Falha ao sincronizar' };
  if (carregando || gravacoes.includes('saving')) return { state: 'saving', label: 'Salvando…' };
  return { state: 'idle', label: 'Sincronizado' };
}
