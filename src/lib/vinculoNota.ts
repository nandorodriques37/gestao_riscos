// Ligação opcional de uma página de Anotações a um registro das camadas da
// cadeia: um objetivo, uma iniciativa ou um risco. É tipo + id, sem chave
// estrangeira — são três tabelas, e uma FK só aponta para uma. Quem lê trata o
// registro que sumiu ("ligação perdida") em vez de o banco apagar a página.
//
// Vale dos dois lados (como `notaImagens.ts`): o servidor recusa a combinação
// inválida e a tela só oferece o que o servidor aceitaria.
// Sem imports: o servidor carrega este arquivo com ESM estrito (`.js`).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function ehUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

export type TipoVinculo = 'objetivo' | 'iniciativa' | 'risco';
/** `''` = página sem ligação. */
export type TipoVinculoNota = '' | TipoVinculo;

export const TIPOS_VINCULO: readonly TipoVinculo[] = ['objetivo', 'iniciativa', 'risco'];

export const ROTULO_VINCULO: Record<TipoVinculo, string> = {
  objetivo: 'Objetivo',
  iniciativa: 'Iniciativa',
  risco: 'Risco',
};

export function ehTipoVinculo(v: unknown): v is TipoVinculo {
  return typeof v === 'string' && (TIPOS_VINCULO as readonly string[]).includes(v);
}

/**
 * Tipo e id andam juntos: os dois vazios (sem ligação) ou os dois preenchidos,
 * com tipo conhecido e id em formato de uuid. `null` = válido.
 */
export function validarVinculo(tipo: unknown, id: unknown): string | null {
  const semTipo = tipo == null || tipo === '';
  const semId = id == null || id === '';
  if (semTipo && semId) return null;
  if (semTipo || semId) return 'A ligação precisa de tipo e registro.';
  if (!ehTipoVinculo(tipo)) return 'Tipo de ligação inválido.';
  if (!ehUuid(id)) return 'Registro da ligação inválido.';
  return null;
}

/** Um registro a que a página pode se ligar, já com o nome que a lista mostra. */
export interface AlvoVinculo {
  tipo: TipoVinculo;
  id: string;
  rotulo: string;
}

/** O alvo da ligação gravada, ou nulo (sem ligação, ou o registro foi excluído). */
export function alvoDoVinculo(
  tipo: TipoVinculoNota | string,
  id: string | null | undefined,
  alvos: readonly AlvoVinculo[],
): AlvoVinculo | null {
  if (!id || !ehTipoVinculo(tipo)) return null;
  return alvos.find(a => a.tipo === tipo && a.id === id) ?? null;
}

/** Os alvos de um tipo, em ordem de nome (pt-BR, sem distinguir acento). */
export function alvosDoTipo(tipo: TipoVinculo, alvos: readonly AlvoVinculo[]): AlvoVinculo[] {
  return alvos.filter(a => a.tipo === tipo).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}
