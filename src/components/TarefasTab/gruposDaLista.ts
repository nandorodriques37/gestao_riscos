import type { GrupoDono } from '../../lib/agrupamentoDono';
import type { GrupoFila } from '../../lib/agrupamentoFila';
import type { GrupoFrente } from '../../lib/agrupamentoFrente';
import type { GrupoSemana } from '../../lib/minhaSemana';

/** Grupo da Lista: por pessoa, por fila, por frente, ou seção da semana. */
export type GrupoLista = GrupoDono | GrupoFila | GrupoFrente | GrupoSemana;

/** O grupo por pessoa é o único sem `tipoGrupo`. */
export function tipoDoGrupo(g: GrupoLista): 'pessoa' | 'fila' | 'frente' | 'semana' {
  return 'tipoGrupo' in g ? g.tipoGrupo : 'pessoa';
}
