// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ObjetivosTab } from './ObjetivosTab';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { Iniciativa, Kr, Medicao, Objetivo } from '../../types';

// O ritmo depende do dia: o relógio fica parado, só o Date.
beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-20T12:00:00'));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const objetivos = [
  { id: 'a', descricao: 'Disponibilidade', status: 'ativo', prazo: '2027-01-01', dono_id: 'p', version: 1 },
  { id: 'b', descricao: 'Margem', status: 'ativo', prazo: null, dono_id: null, version: 1 },
] as Objetivo[];

// k1 tem régua e está bem atrás: partiu de 8 em janeiro, meta 4 em 01/01/27,
// e em dezembro está em 7,5. k2 não tem meta: Meta vaga.
const krs = [
  { id: 'k1', objetivo_id: 'a', titulo: 'Ruptura', unidade: '%', baseline: 8, meta: 4, inicio: '2026-01-01', prazo: '2027-01-01', version: 3 },
  { id: 'k2', objetivo_id: 'b', titulo: 'Margem bruta', unidade: '%', baseline: 20, meta: null, inicio: null, prazo: null, version: 1 },
] as Kr[];

const medicoes = [
  { id: 'm1', objetivo_id: 'a', kr_id: 'k1', data: '2026-12-01', valor: 7.5 },
] as Medicao[];

const iniciativas = [
  { id: 'i2', objetivo_id: 'a', kr_id: 'k1', nome: 'Rever pedidos', status: 'em_execucao', impacto_rs: 50_000, version: 2 },
  { id: 'i4', objetivo_id: 'b', kr_id: null, nome: 'Renegociar fretes', status: 'em_execucao', impacto_rs: null, version: 5 },
] as Iniciativa[];

function montar() {
  const pf = {
    portfolio: {
      objetivos, iniciativas, krs, medicoes, acoes_risco: [], marcos: [],
      pessoas: [{ id: 'p', nome: 'Ana' }],
    },
    loading: false, saving: false, error: null, clearError: vi.fn(),
    createEntidade: vi.fn(async () => true),
    patchEntidade: vi.fn(async () => true),
    deleteEntidade: vi.fn(async () => true),
    refresh: vi.fn(async () => true),
    reordenarObjetivos: vi.fn(async () => true),
  } as unknown as UsePortfolio;
  const onAbrirIniciativa = vi.fn();
  render(
    <ObjetivosTab
      riscos={[]} pf={pf}
      onIrPara={vi.fn()} onAbrirIniciativa={onAbrirIniciativa} onAbrirRisco={vi.fn()} onCriarIniciativa={vi.fn()}
    />,
  );
  return { pf, onAbrirIniciativa };
}

it('o título conta os KRs pela confiança, e o KR mais atrás vira o "Comece por aqui"', () => {
  montar();
  expect(screen.getByText('Direção · Plano')).toBeTruthy();
  expect(screen.getByText('1 de 2 KRs fora do ritmo; 1 ainda sem número')).toBeTruthy();
  const faixa = screen.getByRole('region', { name: 'Confiança dos 2 KRs' });
  expect(within(faixa).getByRole('img').getAttribute('aria-label')).toBe('Em risco: 1, Meta vaga: 1');
  const nota = within(faixa).getByRole('note');
  expect(nota.textContent).toContain('Ruptura (Disponibilidade) está em 7,5 %; o ritmo pedia 4,1 % hoje.');
});

it('a linha recolhida mostra o KR 1 com a confiança escrita', () => {
  montar();
  const linhas = screen.getAllByRole('button', { name: /^Detalhe de / });
  expect(linhas).toHaveLength(2);
  expect(screen.getAllByText('Em risco').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Meta vaga').length).toBeGreaterThan(0);
});

it('o detalhe lista o KR, quem o move, e desvincular pede confirmação e solta só o KR', async () => {
  const { pf } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Detalhe de Disponibilidade' }));
  const detalhe = screen.getByRole('region', { name: 'Detalhe de Disponibilidade' });
  expect(within(detalhe).getByText('KR 1')).toBeTruthy();
  expect(within(detalhe).getByText('Ruptura')).toBeTruthy();
  const krs1 = detalhe.querySelector('.kr-lista') as HTMLElement;
  expect(within(krs1).getByRole('button', { name: 'Rever pedidos' })).toBeTruthy();

  fireEvent.click(within(detalhe).getByRole('button', { name: 'Desvincular Rever pedidos do KR 1' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Desvincular' }));
  await waitFor(() => expect(pf.patchEntidade).toHaveBeenCalledWith('iniciativas', 'i2', { kr_id: null }, 2));
});

it('excluir o KR diz o que vai junto e relê o pacote', async () => {
  const { pf } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Detalhe de Disponibilidade' }));
  fireEvent.click(screen.getByRole('button', { name: 'Editar KR' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Excluir KR' }));
  const dialogo = await screen.findByRole('dialog', { name: /Excluir KR 1 "Ruptura"/ });
  expect(dialogo.textContent).toContain('A leitura registrada vai junto.');
  expect(dialogo.textContent).toContain('1 iniciativa deixa de mover um KR.');
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Excluir KR' }));
  await waitFor(() => expect(pf.deleteEntidade).toHaveBeenCalledWith('krs', 'k1'));
  await waitFor(() => expect(pf.refresh).toHaveBeenCalled());
});

it('a Revisão agrupa os pinos e "Escolher o KR" manda KR e objetivo juntos', async () => {
  const { pf } = montar();
  fireEvent.click(screen.getByRole('button', { name: /^Revisão/ }));
  const revisao = screen.getByRole('region', { name: 'Revisão do plano' });
  expect(within(revisao).getByRole('heading', { name: /Meta vaga/ })).toBeTruthy();
  expect(within(revisao).getByRole('heading', { name: /Vínculo fraco/ })).toBeTruthy();
  expect(within(revisao).getByRole('heading', { name: /Dono/ })).toBeTruthy();
  expect(within(revisao).getByText('não move nenhum KR', { exact: false })).toBeTruthy();

  fireEvent.click(within(revisao).getByRole('button', { name: 'Escolher o KR' }));
  const modal = await screen.findByRole('dialog', { name: /Escolher o KR que a iniciativa move/ });
  fireEvent.click(within(modal).getByLabelText(/KR 1 · Ruptura/));
  expect(modal.textContent).toContain('passa para o objetivo deste KR');
  fireEvent.click(within(modal).getByRole('button', { name: 'Vincular' }));
  await waitFor(() => expect(pf.patchEntidade).toHaveBeenCalledWith(
    'iniciativas', 'i4', { kr_id: 'k1', objetivo_id: 'a' }, 5,
  ));
});

it('o nome de uma iniciativa na Revisão abre a iniciativa', () => {
  const { onAbrirIniciativa } = montar();
  fireEvent.click(screen.getByRole('button', { name: /^Revisão/ }));
  const revisao = screen.getByRole('region', { name: 'Revisão do plano' });
  fireEvent.click(within(revisao).getByRole('button', { name: 'Renegociar fretes' }));
  expect(onAbrirIniciativa).toHaveBeenCalledWith('i4');
});
