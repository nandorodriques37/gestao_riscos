import { describe, expect, it } from 'vitest';
import type { Kr } from '../../types';
import type { RitmoKr } from '../../lib/planoKr';
import { caminhoDoKr, descreverSerie, numeroIndicador, pedidoDeHoje, valorDoKr } from './objetivosUi';

describe('numeroIndicador', () => {
  it('mantém as casas do próprio número, até duas: a meta de 5,89 não vira 5,9', () => {
    expect(numeroIndicador(5.89)).toBe('5,89');
    expect(numeroIndicador(8.4)).toBe('8,4');
    expect(numeroIndicador(145)).toBe('145');
    expect(numeroIndicador(5.894)).toBe('5,89');
  });

  it('separa o milhar e abrevia de 1 milhão em diante', () => {
    expect(numeroIndicador(12500)).toBe('12.500');
    expect(numeroIndicador(15_000_000)).toBe('15 mi');
    expect(numeroIndicador(15_250_000)).toBe('15,25 mi');
  });

  it('sem número é travessão', () => {
    expect(numeroIndicador(null)).toBe('—');
  });
});

describe('valorDoKr', () => {
  it('a unidade vem depois do número; o real, antes', () => {
    expect(valorDoKr(5.89, '%')).toBe('5,89 %');
    expect(valorDoKr(41, 'dias')).toBe('41 dias');
    expect(valorDoKr(15_000_000, 'R$')).toBe('R$ 15 mi');
    expect(valorDoKr(3, '')).toBe('3');
    expect(valorDoKr(null, '%')).toBe('—');
  });

  it('vale também para a série descrita ao leitor de tela', () => {
    expect(descreverSerie([{ data: '2026-12-01', valor: 5.89 }], '%')).toBe('Uma leitura: 5,89 % em 01/12/26');
  });
});

describe('caminhoDoKr', () => {
  const kr = (baseline: number | null, meta: number | null, unidade: string) => ({ baseline, meta, unidade }) as Kr;

  it('escreve a unidade uma vez só, no fim; o R$ acompanha cada valor', () => {
    expect(caminhoDoKr(kr(44, 41, 'dias'))).toBe('de 44 para 41 dias');
    expect(caminhoDoKr(kr(6.2, 5.89, '%'))).toBe('de 6,2 para 5,89 %');
    expect(caminhoDoKr(kr(10_000_000, 15_000_000, 'R$'))).toBe('de R$ 10 mi para R$ 15 mi');
  });

  it('sem partida sobra a meta; sem meta não há caminho', () => {
    expect(caminhoDoKr(kr(null, 15_000_000, 'R$'))).toBe('meta R$ 15 mi');
    expect(caminhoDoKr(kr(44, null, 'dias'))).toBeNull();
  });
});

describe('pedidoDeHoje', () => {
  const kr = (baseline: number, meta: number) => ({ baseline, meta }) as Kr;
  const ritmo = (valorEsperado: number | null, pct: number | null) => ({ valorEsperado, pct }) as RitmoKr;

  it('sai com as casas da régua do KR, e ao menos uma', () => {
    // 6,2 → 5,89: a régua anda de centésimo em centésimo, uma casa esconderia o caminho.
    expect(pedidoDeHoje(kr(6.2, 5.89), ritmo(5.9246, 0.5))).toBe(5.92);
    expect(pedidoDeHoje(kr(44, 41), ritmo(41.3437, 0))).toBe(41.3);
  });

  it('nada a pedir quando a meta já foi batida ou não há trilha', () => {
    expect(pedidoDeHoje(kr(44, 41), ritmo(41.3, 1))).toBeNull();
    expect(pedidoDeHoje(kr(44, 41), ritmo(null, 0.2))).toBeNull();
  });
});
