// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Iniciativa, RiskRecord } from '../../types';
import { PriorizacaoTab } from './PriorizacaoTab';

afterEach(cleanup);

const ini = (nome: string, status: Iniciativa['status'], esforco: number, impacto2: number, gravidade: number): Iniciativa => ({
  id: nome, objetivo_id: null, kr_id: null, nome, descricao: '', vetor: 'evitar_perda', fonte: 'risco', dono_id: null, recurso: '',
  esforco, impacto2, gravidade, esforco_dias: null, impacto_rs: null, confianca_impacto: '', inicio: null,
  fim_plano_original: null, fim_plano_atual: null, fim_real: null, motivo_replanejamento: '', status,
  resultado: '', obs: '', version: 1, updated_at: '',
}) as unknown as Iniciativa;

// Pronta 4/1+4 = 8 · Cara 5/4+5 = 6,25 · Barata 3,5/2+4,5 = 6,25 · Lenta 3/2+1 = 2,5
const PRONTA = ini('Pronta', 'concluida', 1, 4, 4);
const CARA = ini('Cara', 'aprovada', 4, 5, 5);
const BARATA = ini('Barata', 'em_execucao', 2, 3.5, 4.5);
const LENTA = ini('Lenta', 'aprovada', 2, 3, 1);

const montar = (iniciativas: Iniciativa[]) => render(
  <PriorizacaoTab records={[]} iniciativas={iniciativas} objetivos={[]} pessoas={[]} onAbrirIniciativa={vi.fn()} />,
);
const titulo = () => document.querySelector('.page-title')?.textContent;
const ranking = () => [...document.querySelectorAll('.ranked-item')].map(e => e.textContent ?? '');

describe('PriorizacaoTab', () => {
  // Mandava começar pela iniciativa que já estava concluída.
  it('título e "Comece por aqui" só contam o que está aberto', () => {
    montar([PRONTA, CARA, BARATA, LENTA]);
    expect(titulo()).toBe('2 iniciativas abertas rendem mais com menos esforço');
    expect(screen.getByRole('note').textContent).toContain('Comece por aqui: Barata, com prioridade 6,25 e esforço 2.');
  });

  it('"lideram a fila" não é afirmado: ganho rápido pode estar no fim do ranking', () => {
    montar([CARA, BARATA, LENTA]);
    expect(screen.getByRole('note').textContent).not.toContain('lideram');
  });

  it('empate de prioridade: vem antes quem custa menos', () => {
    montar([CARA, BARATA]);
    expect(ranking().map(t => /Cara|Barata/.exec(t)?.[0])).toEqual(['Barata', 'Cara']);
  });

  it('a concluída continua no ranking, com a palavra', () => {
    montar([PRONTA, CARA]);
    const [primeira, segunda] = ranking();
    expect(primeira).toContain('Pronta');
    expect(primeira).toContain('concluída');
    expect(segunda).not.toContain('concluída');
  });

  it('quadrante com uma ação só diz "1 ação"', () => {
    const risco = { acoes: 'Rever parâmetro', status: '', esforco: 1, impacto2: 4, gravidade: 4 } as unknown as RiskRecord;
    render(<PriorizacaoTab records={[risco]} iniciativas={[]} objetivos={[]} pessoas={[]} onAbrirIniciativa={vi.fn()} />);
    fireEvent.click(document.querySelector('.quadrant-pill')!);
    expect(document.querySelector('.ranked-list-title')?.textContent).toBe('Ganho rápido · 1 ação');
  });

  it('sem nada aberto no recorte, não recomenda por onde começar', () => {
    montar([PRONTA, CARA]);
    fireEvent.click(screen.getByRole('button', { name: 'Concluído' }));
    expect(titulo()).toBe('Priorização');
    expect(screen.queryByRole('note')).toBeNull();
  });
});
