import { describe, expect, it } from 'vitest';
import { LACUNAS, rotuloAbrir, rotuloDoRecorte } from './portfolioUi';

describe('rotuloAbrir', () => {
  it('diz quantos itens o recorte traz, no gênero da camada', () => {
    expect(rotuloAbrir('risco_sem_tratamento', 12)).toBe('Abrir os 12');
    expect(rotuloAbrir('iniciativa_parada', 9)).toBe('Abrir as 9');
    expect(rotuloAbrir('trabalho_atrasado', 7)).toBe('Abrir as 7');
  });

  it('com um item só, nomeia o item em vez de "os 1"', () => {
    expect(rotuloAbrir('objetivo_sem_iniciativa', 1)).toBe('Abrir o objetivo');
    expect(rotuloAbrir('trabalho_sem_dono', 1)).toBe('Abrir a tarefa');
  });

  it('usa o tipo dos ids, não a camada: "iniciativa sem objetivo" abre iniciativas', () => {
    expect(rotuloAbrir('iniciativa_sem_objetivo', 3)).toBe('Abrir as 3');
  });
});

describe('rotuloDoRecorte', () => {
  it('nomeia o elo que o recorte mostra, com a contagem', () => {
    expect(rotuloDoRecorte('risco_sem_objetivo', 21)).toBe(`${LACUNAS.risco_sem_objetivo.titulo}: 21`);
  });

  it('chave desconhecida na URL não quebra a faixa', () => {
    expect(rotuloDoRecorte('inventada', 0)).toBe('Itens que precisam de atenção: 0');
  });
});
