// Páginas que parecem a mesma: "Projeto Pysha" e "Projeto - Pysha". A dica na
// lista só APONTA — juntar é abrir as duas lado a lado, quem decide o que
// copiar de uma para a outra é a pessoa. Nada aqui apaga ou muda página.
import { chaveDoNome } from './nomes';

/**
 * Chave de comparação de um título: a do nome (sem acento, sem caixa, sem
 * espaço repetido) e também sem pontuação e sem os traços de separação, que
 * é onde dois títulos "iguais" costumam divergir. Vazio = sem chave.
 */
export function chaveDoTitulo(titulo: string): string {
  return chaveDoNome(titulo)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PaginaTitulada {
  id: string;
  titulo: string;
}

/**
 * Para cada página que tem uma gêmea, a gêmea. Em grupos de três ou mais, cada
 * página aponta para a primeira da lista que não é ela — a ordem da lista que
 * a tela mostra, então a dica não muda de lugar a cada gravação.
 * Página sem título não se repete: "sem título" não é nome.
 */
export function paginasRepetidas<T extends PaginaTitulada>(paginas: readonly T[]): Map<string, T> {
  const porChave = new Map<string, T[]>();
  for (const p of paginas) {
    const chave = chaveDoTitulo(p.titulo);
    if (!chave) continue;
    const grupo = porChave.get(chave);
    if (grupo) grupo.push(p);
    else porChave.set(chave, [p]);
  }
  const gemeas = new Map<string, T>();
  for (const grupo of porChave.values()) {
    if (grupo.length < 2) continue;
    for (const p of grupo) gemeas.set(p.id, grupo.find(o => o.id !== p.id)!);
  }
  return gemeas;
}

/** O que mudar nas duas metades da tela para mostrar duas páginas lado a lado; `null` = não mexe. */
export interface PlanoDeJuntar {
  cima: string | null;
  baixo: string | null;
}

/**
 * "Juntar" só ABRE as duas páginas, uma em cada metade; nada é copiado nem
 * apagado. Uma página nunca troca de metade (o texto local mora na instância),
 * então quem já está na tela fica onde está e a outra ocupa a metade livre.
 */
export function planoDeJuntar(
  atual: { cima: string | null; baixo: string | null },
  a: string,
  b: string,
): PlanoDeJuntar {
  const par = new Set([a, b]);
  if (atual.cima && par.has(atual.cima)) {
    const outra = atual.cima === a ? b : a;
    return { cima: null, baixo: atual.baixo === outra ? null : outra };
  }
  if (atual.baixo && par.has(atual.baixo)) {
    const outra = atual.baixo === a ? b : a;
    return { cima: outra, baixo: null };
  }
  return { cima: a, baixo: b };
}
