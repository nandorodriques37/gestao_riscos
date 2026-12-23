import { describe, expect, it } from 'vitest';
import { lugarDoMenu } from './lugarDoMenu';

const JANELA = 844;
const BARRA = 64;
/** Botão de 44px de altura com o topo em `top`. */
const botao = (top: number) => ({ top, bottom: top + 44 });

/** Onde o menu acaba, contando a rolagem interna quando ele não coube inteiro. */
function faixa(top: number, altura: number, janela = JANELA, barra = BARRA) {
  const l = lugarDoMenu(botao(top), altura, janela, barra);
  return { ini: l.top, fim: l.top + (l.max ?? altura), max: l.max };
}

describe('lugarDoMenu', () => {
  it('cabe embaixo do botão: fica embaixo', () => {
    expect(lugarDoMenu(botao(100), 300, JANELA, BARRA)).toEqual({ top: 148 });
  });

  it('não cabe embaixo por causa da barra de baixo: vai para cima', () => {
    expect(lugarDoMenu(botao(500), 300, JANELA, BARRA)).toEqual({ top: 196 });
  });

  it('só cabe inteiro por cima da barra de baixo: cobre a barra, que ele fecha ao sair', () => {
    expect(lugarDoMenu(botao(340), 440, JANELA, BARRA)).toEqual({ top: 388 });
  });

  it('não cabe em lado nenhum: o maior deles, com rolagem dentro', () => {
    expect(lugarDoMenu(botao(100), 900, JANELA, BARRA)).toEqual({ top: 148, max: 688 });
    expect(lugarDoMenu(botao(600), 900, JANELA, BARRA)).toEqual({ top: 8, max: 588 });
  });

  it('em qualquer altura do botão, nunca o cobre nem sai da janela', () => {
    for (const janela of [568, 667, 844, 900]) {
      for (let top = 0; top + 44 <= janela; top += 7) {
        for (const altura of [150, 260, 420]) {
          const { ini, fim } = faixa(top, altura, janela);
          expect(ini).toBeGreaterThanOrEqual(8);
          expect(fim).toBeLessThanOrEqual(janela - 8);
          expect(fim <= top || ini >= top + 44).toBe(true);
        }
      }
    }
  });
});
