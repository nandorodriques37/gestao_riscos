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
