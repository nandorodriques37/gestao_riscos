// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Iniciativa, Pessoa, StoredTask } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';

const fetchTasks = vi.fn<() => Promise<StoredTask[]>>();
vi.mock('../../lib/tasksApi', () => ({ fetchTasks: () => fetchTasks() }));

import { PessoasTab } from './PessoasTab';

afterEach(cleanup);
beforeEach(() => { fetchTasks.mockReset(); fetchTasks.mockResolvedValue([]); });

let seq = 0;
const pessoa = (nome: string, o: Partial<Pessoa> = {}): Pessoa => ({
  id: `p-${nome}`, nome, papel: '', area: '', dias_projeto_mes: null, ativo: true, version: 1, updated_at: '', ...o,
});
const iniciativa = (dono: Pessoa | null, status: Iniciativa['status'] = 'em_execucao'): Iniciativa => ({
  id: `i${++seq}`, objetivo_id: 'o1', kr_id: null, nome: `Ini ${seq}`, descricao: '', vetor: 'evitar_perda', fonte: 'risco',
  dono_id: dono?.id ?? null, recurso: '', esforco: null, impacto2: null, gravidade: null, esforco_dias: null,
  impacto_rs: null, confianca_impacto: '', inicio: null, fim_plano_original: null, fim_plano_atual: null, fim_real: null, motivo_replanejamento: '',
  status, resultado: '', obs: '', version: 1, updated_at: '',
});
const tarefa = (dono: Pessoa, fila: StoredTask['fila'], status = 'A fazer'): StoredTask => ({
  id: `t${++seq}`, version: 1, tipo: '', tarefa: 'x', status, fila, dono_id: dono.id, prazo: null, risco_id: null, triagem: '',
} as unknown as StoredTask);

function montar(pessoas: Pessoa[], iniciativas: Iniciativa[], patch = vi.fn(async () => true)) {
  const pf = {
    portfolio: { pessoas, objetivos: [], krs: [], medicoes: [], iniciativas, marcos: [], acoes_risco: [] },
    loading: false, error: null, clearError: vi.fn(), createEntidade: vi.fn(), patchEntidade: patch,
    deleteEntidade: vi.fn(), mesclarPessoas: vi.fn(),
  } as unknown as UsePortfolio;
  render(<PessoasTab pf={pf} onIrPara={vi.fn()} />);
  return { patch };
}

describe('PessoasTab', () => {
  const joao = pessoa('João Fernando');
  const kauan = pessoa('Kauan');
  const lis = pessoa('Lis');
  const joel = pessoa('Joel');

  it('o título afirma a concentração e a barra escreve nome e número', () => {
    const inis = [...Array.from({ length: 3 }, () => iniciativa(joao)), iniciativa(kauan), iniciativa(null, 'aprovada'), iniciativa(joao, 'concluida')];
    montar([joao, kauan, lis, joel], inis);
    expect(document.querySelector('.page-title')?.textContent).toBe('João Fernando é dono de 3 das 5 iniciativas ativas');
    expect(document.querySelector('.page-title em')?.textContent).toBe('3 das 5');
    const barra = screen.getByRole('img', { name: /João Fernando: 3/ });
    expect(barra.getAttribute('aria-label')).toBe('João Fernando: 3; Kauan: 1; Sem dono: 1');
    // O que acontece se a pessoa sair é legenda da barra, não a faixa da aba.
    const legenda = screen.getByText(/do portfólio ativo para junto/);
    expect(legenda.textContent).toContain('60%');
    expect(legenda.closest('.concentracao')).toBeTruthy();
  });

  it('sem concentração, o título não fica em alarme', () => {
    montar([joao, kauan, lis], [iniciativa(joao), iniciativa(kauan), iniciativa(lis)]);
    expect(document.querySelector('.page-title')?.textContent).toContain('é dono de 1 das 3 iniciativas ativas');
    expect(document.querySelector('.page-title em')).toBeNull();
  });

  it('sem dono em nenhuma iniciativa, usa a reserva', () => {
    montar([joao], [iniciativa(null), iniciativa(null)]);
    expect(document.querySelector('.page-title')?.textContent).toBe('Nenhuma das 2 iniciativas ativas tem dono');
  });

  it('recolhe quem não tem iniciativa nem tarefa e abre com "ver"', async () => {
    fetchTasks.mockResolvedValue([tarefa(kauan, 'proximo')]);
    montar([joao, kauan, lis, joel], [iniciativa(joao)]);
    await waitFor(() => expect(screen.getByLabelText('Editar Kauan')).toBeTruthy());
    expect(screen.queryByLabelText('Editar Lis')).toBeNull();
    const aviso = screen.getByText(/2 pessoas sem iniciativa nem tarefa aberta/);
    expect(aviso.textContent).toContain('Joel, Lis');
    fireEvent.click(within(aviso).getByRole('button', { name: 'ver' }));
    expect(screen.getByLabelText('Editar Lis')).toBeTruthy();
  });

  it('acima do limite de iniciativas em execução é alerta escrito, não o medidor de criticidade', () => {
    montar([joao, kauan], [iniciativa(joao), iniciativa(joao), iniciativa(joao), iniciativa(joao), iniciativa(kauan)]);
    const celula = (nome: string) => within(screen.getByLabelText(`Editar ${nome}`)).getAllByRole('cell')[1];
    expect(celula('João Fernando').textContent).toBe('4');
    expect(celula('João Fernando').querySelector('[data-tier]')).toBeNull();
    expect(celula('João Fernando').querySelector('.acima-do-limite')?.getAttribute('title')).toBe('4 em execução ao mesmo tempo; o limite é 2');
    expect(celula('Kauan').querySelector('.acima-do-limite')).toBeNull();
  });

  it('mostra as vagas do Agora e "cheio" no limite', async () => {
    fetchTasks.mockResolvedValue([tarefa(joao, 'agora'), tarefa(joao, 'agora'), tarefa(joao, 'agora'), tarefa(kauan, 'agora'), tarefa(kauan, 'agora', 'Concluída')]);
    montar([joao, kauan], [iniciativa(joao), iniciativa(kauan)]);
    const linhaJoao = await screen.findByLabelText('Editar João Fernando');
    await waitFor(() => expect(within(linhaJoao).getByText('cheio')).toBeTruthy());
    expect(within(screen.getByLabelText('Editar Kauan')).getByText('1/3')).toBeTruthy();
  });

  describe('faixa "Comece por aqui"', () => {
    const mes = new Date().toISOString().slice(0, 7);
    const comCarga = (dono: Pessoa, dias: number): Iniciativa => ({
      ...iniciativa(dono), esforco_dias: dias, inicio: `${mes}-01`, fim_plano_atual: `${mes}-28`,
    });
    const frase = () => screen.getByRole('note').querySelector('.insight-frase')!.textContent;
    const subtitulo = () => document.querySelector('.page-subtitle')!.textContent;

    it('quem tem carga medida e nenhum teto: o botão abre a ficha de quem tem mais, no campo', async () => {
      montar([joao, kauan, lis, joel], [comCarga(joao, 30), comCarga(kauan, 8), comCarga(lis, 4)]);
      expect(frase()).toBe('Comece por aqui: declare a capacidade de João Fernando, Kauan e Lis: têm carga medida e nenhum teto.');
      expect(subtitulo()).toBe('São 30 dias de projeto neste mês, sem capacidade declarada para comparar.');
      expect(document.querySelector('.pessoas-aviso')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Declarar capacidade' }));
      expect(await screen.findByDisplayValue('João Fernando')).toBeTruthy();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Capacidade de projeto')));
    });

    it('uma pessoa só, e mais de três', () => {
      montar([joao], [comCarga(joao, 30)]);
      expect(frase()).toBe('Comece por aqui: declare a capacidade de João Fernando: tem carga medida e nenhum teto.');
      cleanup();
      montar([joao, kauan, lis, joel], [comCarga(joao, 30), comCarga(kauan, 8), comCarga(lis, 4), comCarga(joel, 2)]);
      expect(frase()).toBe('Comece por aqui: declare a capacidade de João Fernando, Kauan e mais 2 pessoas: têm carga medida e nenhum teto.');
    });

    it('sobrecarga vem antes de teto que falta', () => {
      const ana = pessoa('Ana', { dias_projeto_mes: 20 });
      montar([ana, kauan], [comCarga(ana, 35), comCarga(kauan, 8)]);
      expect(frase()).toBe('Comece por aqui: alivie Ana: são 35 dias neste mês para 20 de capacidade, 75% acima.');
      expect(subtitulo()).toBe('São 35 dias de projeto neste mês, para 20 de capacidade.');
      expect(screen.getByRole('button', { name: 'Abrir iniciativas' })).toBeTruthy();
    });

    it('sem carga medida não há o que recomendar', () => {
      montar([joao, kauan], [iniciativa(joao)]);
      expect(screen.queryByRole('note')).toBeNull();
      expect(subtitulo()).toBe('Sem esforço e datas que cubram este mês, a carga não pode ser medida.');
    });
  });

  it('"Mostrar inativos" só existe quando há inativos', () => {
    montar([joao, pessoa('Saiu', { ativo: false })], [iniciativa(joao)]);
    expect(screen.queryByLabelText('Editar Saiu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar inativos · 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'ver' }));
    expect(screen.getByLabelText('Editar Saiu')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ocultar inativos' })).toBeTruthy();
    cleanup();
    montar([joao], [iniciativa(joao)]);
    expect(screen.queryByRole('button', { name: /inativos/ })).toBeNull();
    expect(screen.getByRole('button', { name: '+ Nova pessoa' })).toBeTruthy();
  });

  // "0 acima da capacidade" sem teto declarado parecia tudo bem: não há régua.
  it('sem nenhuma capacidade declarada, "Acima da capacidade" é travessão, não zero', () => {
    montar([joao], [iniciativa(joao)]);
    const kpi = () => screen.getByText('Acima da capacidade').closest('.kpi-card')?.textContent;
    expect(kpi()).toContain('—');
    expect(kpi()).not.toContain('0');
    expect(kpi()).toContain('ninguém declarou o teto');
  });

  it('com capacidade declarada e ninguém acima, o zero volta a valer', () => {
    montar([pessoa('Ana', { dias_projeto_mes: 20 })], []);
    const kpi = screen.getByText('Acima da capacidade').closest('.kpi-card')?.textContent;
    expect(kpi).toContain('0');
    expect(kpi).toContain('ninguém passou do teto');
  });

  it('"declarar" abre a ficha já no campo de capacidade', async () => {
    montar([joao], [iniciativa(joao)]);
    fireEvent.click(await screen.findByRole('button', { name: 'declarar' }));
    const campo = await screen.findByLabelText('Capacidade de projeto');
    await waitFor(() => expect(document.activeElement).toBe(campo));
  });

  it('o painel Faltam dados conta capacidade, área e esforço', () => {
    montar([joao, kauan, pessoa('Ana', { dias_projeto_mes: 10, area: 'S&OP' })], [iniciativa(joao)]);
    const p = screen.getByLabelText('Faltam dados');
    expect(within(p).getByText('Capacidade mensal').parentElement?.textContent).toContain('1/3');
    expect(within(p).getByText('Área').parentElement?.textContent).toContain('1/3');
    expect(within(p).getByText('Esforço da iniciativa').parentElement?.textContent).toContain('0/1');
  });
});
