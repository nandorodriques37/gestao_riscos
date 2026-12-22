import { describe, expect, it } from 'vitest';
import type { Pessoa } from '../types';
import type { ChaveLacuna } from './portfolioMetrics';
import { LACUNAS, rotuloAbrir, rotuloDoRecorte } from './portfolioUi';
import { recorteDaPessoa } from './recortes';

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

describe('a frase do "Comece por aqui" de cada elo', () => {
  const frase = (chave: ChaveLacuna, n: number) => { const f = LACUNAS[chave].comece(n); return f.antes + f.alvo + f.depois; };

  it('começa com verbo e concorda com a contagem', () => {
    expect(frase('risco_sem_objetivo', 21)).toBe('ligue a mitigação de 21 riscos a uma iniciativa; sem ela, não sustentam objetivo nenhum.');
    expect(frase('risco_sem_objetivo', 1)).toBe('ligue a mitigação de 1 risco a uma iniciativa; sem ela, não sustenta objetivo nenhum.');
    expect(frase('iniciativa_parada', 1)).toBe('movimente um marco de 1 iniciativa parada há mais de 30 dias.');
    expect(frase('trabalho_sem_dono', 3)).toBe('dê um dono a 3 tarefas; sem dono, ninguém responde por elas.');
  });

  it('todo elo tem a sua, em minúscula depois dos dois-pontos e com ponto final', () => {
    for (const chave of Object.keys(LACUNAS) as ChaveLacuna[]) {
      for (const n of [1, 5]) expect(frase(chave, n)).toMatch(/^[a-zçê].*\.$/);
    }
  });
});

describe('rotuloDoRecorte', () => {
  it('nomeia o elo que o recorte mostra, com a contagem', () => {
    expect(rotuloDoRecorte('risco_sem_objetivo', 21)).toBe(`${LACUNAS.risco_sem_objetivo.titulo}: 21`);
  });

  it('recorte que não é elo partido também tem nome próprio', () => {
    expect(rotuloDoRecorte('iniciativa_sem_kr', 21)).toBe('Iniciativa aberta que não move KR: 21');
  });

  it('o recorte que veio de Pessoas diz de quem é a lista', () => {
    const pessoas = [{ id: 'p1', nome: 'João Fernando' }] as Pessoa[];
    expect(rotuloDoRecorte(recorteDaPessoa('iniciativas', 'p1'), 12, pessoas)).toBe('Iniciativas ativas de João Fernando: 12');
    expect(rotuloDoRecorte(recorteDaPessoa('tarefas', 'p1'), 31, pessoas)).toBe('Tarefas abertas de João Fernando: 31');
    // A ficha pode ter sido excluída ou juntada a outra depois do link.
    expect(rotuloDoRecorte(recorteDaPessoa('tarefas', 'p9'), 0, pessoas)).toBe('Tarefas abertas de quem não tem mais ficha: 0');
  });

  it('chave desconhecida na URL não quebra a faixa', () => {
    expect(rotuloDoRecorte('inventada', 0)).toBe('Itens que precisam de atenção: 0');
  });
});
