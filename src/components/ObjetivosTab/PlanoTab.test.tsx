// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ContextType } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ObjetivosTab } from './ObjetivosTab';
import { RecorteContext } from '../common/recorte';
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

function montar(troca: Partial<UsePortfolio['portfolio']> = {}, recorte: ContextType<typeof RecorteContext> = null) {
  const pf = {
    portfolio: {
      objetivos, iniciativas, krs, medicoes, acoes_risco: [], marcos: [],
      pessoas: [{ id: 'p', nome: 'Ana' }], ...troca,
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
    <RecorteContext.Provider value={recorte}>
      <ObjetivosTab
        riscos={[]} pf={pf} idsDoRecorte={recorte ? new Set(['b']) : null}
        onIrPara={vi.fn()} onAbrirIniciativa={onAbrirIniciativa} onAbrirRisco={vi.fn()} onCriarIniciativa={vi.fn()}
      />
    </RecorteContext.Provider>,
  );
  return { pf, onAbrirIniciativa };
}

it('o título conta os KRs pela confiança, na mesma conta da faixa', () => {
  montar();
  expect(screen.getByText('Direção · Plano')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 1, name: '1 de 2 KRs fora do ritmo; 1 ainda sem número' })).toBeTruthy();
  const faixa = screen.getByRole('region', { name: 'Confiança dos 2 KRs' });
  expect(within(faixa).getByRole('img').getAttribute('aria-label')).toBe('Em risco: 1, Meta vaga: 1');
});

it('"Comece por aqui" abre no KR mais atrás: com leitura recente, leva a quem o move', () => {
  montar();
  const nota = screen.getByRole('note');
  expect(document.querySelector('.page-bar')!.nextElementSibling).toBe(nota);
  expect(nota.textContent).toContain('reveja quem move Ruptura: está em 7,5 e o ritmo já pede 4,1 %.');
  expect(screen.queryByRole('region', { name: 'Detalhe de Disponibilidade' })).toBeNull();
  fireEvent.click(within(nota).getByRole('button', { name: 'Abrir o objetivo' }));
  expect(screen.getByRole('region', { name: 'Detalhe de Disponibilidade' })).toBeTruthy();
});

it('com a leitura vencida, "Comece por aqui" pede a leitura antes de julgar o ritmo', async () => {
  montar({ medicoes: [{ ...medicoes[0], data: '2026-09-26' }] });
  const nota = screen.getByRole('note');
  expect(nota.textContent).toContain('meça Ruptura: a última leitura é de 26/09 e deu 7,5; o ritmo já pede 4,1 %.');
  fireEvent.click(within(nota).getByRole('button', { name: 'Registrar leitura' }));
  expect(await screen.findByRole('dialog', { name: /KR 1/ })).toBeTruthy();
});

it('sem KR em risco, "Comece por aqui" leva à pauta da revisão', () => {
  montar({ medicoes: [{ ...medicoes[0], valor: 4 }] });
  const nota = screen.getByRole('note');
  expect(nota.textContent).toContain('a começar por 1 meta vaga.');
  fireEvent.click(within(nota).getByRole('button', { name: 'Abrir a revisão' }));
  expect(screen.getByRole('region', { name: 'Revisão do plano' })).toBeTruthy();
});

it('a troca de vista fica no cabeçalho; a Revisão tem título próprio e abre direto na pauta', () => {
  montar();
  const cabecalho = document.querySelector('.page-bar') as HTMLElement;
  const vistas = within(cabecalho).getByRole('group', { name: 'Vista do plano' });
  fireEvent.click(within(vistas).getByRole('button', { name: 'Revisão · 4' }));
  expect(screen.getByRole('heading', { level: 1, name: 'A revisão achou 4 pontos no plano; 1 é meta vaga' })).toBeTruthy();
  // Confiança, KPIs e a faixa são da Árvore: aqui a pauta vem logo abaixo do cabeçalho.
  expect(screen.queryByRole('region', { name: 'Confiança dos 2 KRs' })).toBeNull();
  expect(document.querySelector('.kpi-strip')).toBeNull();
  expect(screen.queryByRole('note')).toBeNull();
  expect(cabecalho.nextElementSibling).toBe(screen.getByRole('region', { name: 'Revisão do plano' }));
});

it('chegar com recorte abre a Árvore, onde ele vale; ir à Revisão solta o recorte', () => {
  sessionStorage.setItem('riskMatrix.session.plano.vista', JSON.stringify('revisao'));
  const limpar = vi.fn();
  montar({}, { texto: 'Objetivo ativo sem iniciativa ativa: 1', limpar });
  expect(screen.queryByRole('region', { name: 'Revisão do plano' })).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Detalhe de / })).toHaveLength(1);
  // O aviso do recorte toma o lugar da faixa.
  expect(document.querySelector('.page-bar')!.nextElementSibling!.textContent).toContain('Objetivo ativo sem iniciativa ativa: 1');
  expect(screen.queryByRole('note')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /^Revisão/ }));
  expect(limpar).toHaveBeenCalled();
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
