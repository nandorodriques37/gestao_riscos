/**
 * O trecho que explica por que uma linha passou na busca.
 *
 * A busca da aba Tarefas procura em sete campos, mas a linha só mostra o
 * título: achar "lead time" numa tarefa cujo título não diz isso parecia
 * defeito. Quando o termo NÃO está no título, a linha mostra de onde ele veio
 * ("Observações: …ajustar lead time do CD10…"), com o termo marcado.
 *
 * Regra pura: recebe os campos já na ordem de preferência e devolve o
 * primeiro que casa. Casa sem acento e sem caixa, como a própria busca.
 */
export interface CampoBuscado {
  rotulo: string;
  texto: string | null | undefined;
}

export interface TrechoBusca {
  rotulo: string;
  antes: string;
  achado: string;
  depois: string;
}

/** Caracteres de contexto de cada lado do termo. */
const CONTEXTO = 40;

/** Minúscula e sem acento, CARACTERE A CARACTERE: o índice vale no original. */
export function normalizarBusca(s: string): string {
  let out = '';
  for (const c of s) {
    const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    // Um caractere que vira dois (ß → ss não acontece com NFD; ligaduras raras)
    // quebraria o índice: nesse caso fica o próprio caractere.
    out += base.length === c.length ? base : c.toLowerCase();
  }
  return out;
}

export function trechoDaBusca(busca: string, titulo: string, campos: readonly CampoBuscado[]): TrechoBusca | null {
  const q = normalizarBusca(busca.trim());
  if (!q) return null;
  if (normalizarBusca(titulo).includes(q)) return null;
  for (const { rotulo, texto } of campos) {
    if (!texto) continue;
    const plano = texto.replace(/\s+/g, ' ');
    const i = normalizarBusca(plano).indexOf(q);
    if (i < 0) continue;
    const ini = Math.max(0, i - CONTEXTO);
    const fim = Math.min(plano.length, i + q.length + CONTEXTO);
    return {
      rotulo,
      antes: (ini > 0 ? '…' : '') + plano.slice(ini, i),
      achado: plano.slice(i, i + q.length),
      depois: plano.slice(i + q.length, fim) + (fim < plano.length ? '…' : ''),
    };
  }
  return null;
}
