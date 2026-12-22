// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { FaixaCheckin } from './FaixaCheckin';

afterEach(cleanup);

const linha = (atrasada: boolean) => ({ atrasada }) as unknown as EnrichedTaskRow;
const frase = () => screen.getByRole('note').querySelector('.insight-frase')!.textContent;

describe('faixa do check-in', () => {
  it('diz o que há para decidir e o botão abre o check-in', () => {
    const abrir = vi.fn();
    render(<FaixaCheckin pendentes={[linha(true), linha(false)]} ultimo={null} hoje="2026-12-22" onAbrir={abrir} />);
    expect(frase()).toBe('Comece por aqui: faça o check-in de prazo: 1 tarefa atrasada e 1 sem data. É concluir, adiar ou passar para alguém.');
    fireEvent.click(screen.getByRole('button', { name: 'Fazer o check-in' }));
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('só atrasadas, só sem data', () => {
    render(<FaixaCheckin pendentes={[linha(true), linha(true)]} ultimo={null} hoje="2026-12-22" onAbrir={() => {}} />);
    expect(frase()).toContain('check-in de prazo: 2 tarefas atrasadas.');
    cleanup();
    render(<FaixaCheckin pendentes={[linha(false)]} ultimo={null} hoje="2026-12-22" onAbrir={() => {}} />);
    expect(frase()).toContain('check-in de prazo: 1 tarefa sem data.');
  });

  it('feito há menos de uma semana, diz quando foi e o que sobrou', () => {
    render(<FaixaCheckin pendentes={[linha(true), linha(false)]} ultimo="2026-12-20" hoje="2026-12-22" onAbrir={() => {}} />);
    expect(frase()).toBe('Comece por aqui: volte ao check-in feito há 2 dias: sobraram 1 tarefa atrasada e 1 sem data.');
    expect(screen.getByRole('button', { name: 'Refazer o check-in' })).toBeTruthy();
    cleanup();
    render(<FaixaCheckin pendentes={[linha(true)]} ultimo="2026-12-21" hoje="2026-12-22" onAbrir={() => {}} />);
    expect(frase()).toBe('Comece por aqui: volte ao check-in feito ontem: sobrou 1 tarefa atrasada.');
  });

  it('passada uma semana, volta a pedir o check-in inteiro', () => {
    render(<FaixaCheckin pendentes={[linha(true)]} ultimo="2026-12-15" hoje="2026-12-22" onAbrir={() => {}} />);
    expect(screen.getByRole('button', { name: 'Fazer o check-in' })).toBeTruthy();
  });

  it('sem nada para decidir, não há faixa', () => {
    const { container } = render(<FaixaCheckin pendentes={[]} ultimo={null} hoje="2026-12-22" onAbrir={() => {}} />);
    expect(container.innerHTML).toBe('');
  });
});
