import { routeHash, type AppRoute } from '../../lib/navigation';
import type { TipoVinculo } from '../../lib/vinculoNota';

/** Para onde o chip leva: a aba do registro, já com ele aberto. */
export function destinoDoVinculo(tipo: TipoVinculo, id: string): string {
  const rota: Partial<AppRoute> =
    tipo === 'objetivo' ? { tab: 'objetivos', objetivo: id }
      : tipo === 'iniciativa' ? { tab: 'iniciativas', iniciativa: id }
        : { tab: 'registro', risco: id };
  return routeHash(rota);
}
