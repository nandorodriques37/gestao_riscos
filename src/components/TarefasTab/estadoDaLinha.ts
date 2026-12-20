import type { EnrichedTaskRow } from '../../lib/taskRows';
import type { EstadoDaTarefa } from '../common/EstadoTarefa';

/**
 * Estado da linha pela FORMA do glifo. Atrasada vence o resto (é o que se cobra
 * primeiro); cancelada não tem forma própria e fica no círculo vazio, com a
 * palavra no nome acessível e no `title`. Lida pela linha da tabela e pelo
 * cartão do celular — o mesmo glifo nas duas.
 */
export function estadoDaLinha(row: EnrichedTaskRow): EstadoDaTarefa {
  if (row.normSt === 'Concluída') return 'concluida';
  if (row.atrasada && row.normSt !== 'Cancelada') return 'atrasada';
  if (row.normSt === 'Em andamento') return 'em_andamento';
  return 'a_fazer';
}
