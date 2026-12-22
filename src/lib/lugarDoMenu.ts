/** Vão entre o menu e o botão que o abre. */
const VAO = 4;
/** Folga até a borda da janela. */
const BORDA = 8;

/**
 * Onde pôr um menu preso à janela, medida a altura dele: embaixo do botão; se a
 * barra de baixo do celular atrapalha, em cima; se nem ali, embaixo por cima da
 * barra. Sem lugar inteiro em lado nenhum, o maior deles, com rolagem dentro
 * (`max`). Nunca por cima do próprio botão: o segundo toque cairia numa opção.
 */
export function lugarDoMenu(
  botao: { top: number; bottom: number }, altura: number, janela: number, barra = 0,
): { top: number; max?: number } {
  const abaixo = botao.bottom + VAO;
  const acima = botao.top - VAO;
  const fim = janela - BORDA;
  if (abaixo + altura <= fim - barra) return { top: abaixo };
  if (acima - altura >= BORDA) return { top: acima - altura };
  if (abaixo + altura <= fim) return { top: abaixo };
  return fim - abaixo >= acima - BORDA ? { top: abaixo, max: fim - abaixo } : { top: BORDA, max: acima - BORDA };
}
