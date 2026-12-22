// @vitest-environment jsdom
import { useState, type ContextType } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IniciativasTab } from './IniciativasTab';
import { RecorteContext } from '../common/recorte';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { Iniciativa, Kr, Marco } from '../../types';
import { proximoMarco, comecePorAqui } from './iniciativasUi';
import { formaDoMarco } from '../../lib/marcos';
vi.mock('../common/Historico', () => ({ Historico: () => null }));
beforeEach(() => { sessionStorage.clear(); vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const iniciativas = [
  { id: 'a', nome: 'Reformular BI de rupturas', objetivo_id: 'o', dono_id: 'p', fonte: 'risco', status: 'em_execucao' },
  { id: 'b', nome: 'Rever pedidos', objetivo_id: 'o', dono_id: 'p', fonte: 'risco', status: 'concluida' },
] as Iniciativa[];
const pf = { portfolio: { iniciativas, objetivos: [{ id: 'o', descricao: 'Disponibilidade' }], pessoas: [{ id: 'p', nome: 'Ana' }], marcos: [], acoes_risco: [], krs: [] }, loading: false } as unknown as UsePortfolio;
function Harness({ recorte }: { recorte?: Set<string> }) {
  const [id, setId] = useState<string | null>(null);
  return <IniciativasTab riscos={[]} pf={pf} selecionada={id} onSelecionar={setId} onAbrirRisco={vi.fn()} idsDoRecorte={recorte} />;
}
it('abre detalhe exclusivo e volta preservando busca e foco', () => {
  render(<Harness />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Buscar iniciativas' }), { target: { value: 'rupturas' } });
  fireEvent.click(screen.getByRole('button', { name: 'Reformular BI de rupturas' }));
  expect(screen.queryByRole('textbox', { name: 'Buscar iniciativas' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Detalhe da iniciativa' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '← Voltar ao portfólio' }));
  expect((screen.getByRole('textbox', { name: 'Buscar iniciativas' }) as HTMLInputElement).value).toBe('rupturas');
  expect(screen.queryByRole('button', { name: 'Rever pedidos' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reformular BI de rupturas' }));
});
it('o painel de pendências não fala da matriz, que mora em outra tela, nem promete botão que não tem', () => {
  render(<Harness />);
  const painel = screen.getByRole('complementary', { name: 'Faltam dados' });
  expect(within(painel).queryAllByRole('button')).toHaveLength(0);
  expect(painel.textContent).not.toContain('leva a quem preenche');
});
it('busca respeita também o recorte vindo do painel', () => {
  render(<Harness recorte={new Set(['a'])} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Buscar iniciativas' }), { target: { value: 'pedidos' } });
  expect(screen.getByText('Nenhuma iniciativa com esses filtros')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Rever pedidos' })).toBeNull();
});
it('indicadores filtram e grupos podem ser recolhidos', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: /Concluídas/ }));
  expect(screen.getByRole('button', { name: 'Rever pedidos' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Reformular BI de rupturas' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Recolher Disponibilidade/ }));
  expect(screen.queryByRole('button', { name: 'Rever pedidos' })).toBeNull();
});
it('próximo marco exclui entregues e cancelados e usa plano atual antes do original', () => {
  const marcos = [
    { id: '1', iniciativa_id: 'a', nome: 'Entregue', status: 'entregue', data_plano_original: '2020-01-01' },
    { id: '2', iniciativa_id: 'a', nome: 'Replanejado', status: 'previsto', data_plano_original: '2020-01-01', data_plano_atual: '2027-01-01' },
    { id: '3', iniciativa_id: 'a', nome: 'Vencido', status: 'previsto', data_plano_original: '2025-01-01' },
    { id: '4', iniciativa_id: 'a', nome: 'Cancelado', status: 'cancelado', data_plano_original: '2019-01-01' },
  ] as Marco[];
  expect(proximoMarco(marcos, 'a')?.id).toBe('3');
  expect(proximoMarco(marcos, 'b')).toBeUndefined();
});

it('forma do marco: atrasado vence, o próximo pendente é em curso', () => {
  const m = (o: Partial<Marco>) => ({ id: 'x', iniciativa_id: 'a', nome: 'm', status: 'previsto', data_plano_original: '2999-01-01', ...o }) as Marco;
  expect(formaDoMarco(m({ status: 'entregue' }), '2026-12-12', 'x')).toBe('entregue');
  expect(formaDoMarco(m({}), '2026-12-12', 'x')).toBe('em_curso');
  expect(formaDoMarco(m({}), '2026-12-12', 'outro')).toBe('previsto');
  expect(formaDoMarco(m({ data_plano_original: '2020-01-01' }), '2026-12-12', 'x')).toBe('atrasado');
});
it('comece por aqui: fim vencido primeiro, depois marco vencido, sem marco e sem data', () => {
  const base = { iniciativas, vencidas: [], hoje: '2026-12-12' };
  const venc = { id: 'v', iniciativa_id: 'a', nome: 'Vencido', status: 'previsto', data_plano_original: '2026-12-02' } as Marco;
  const r = comecePorAqui({ ...base, marcos: [venc], atrasadas: [iniciativas[0]], semMarco: [iniciativas[1]] });
  expect(r).toMatchObject({ kind: 'marco_vencido', dias: 10 });
  expect(comecePorAqui({ ...base, vencidas: [iniciativas[0]], marcos: [venc], atrasadas: [iniciativas[0]], semMarco: [] }))
    .toMatchObject({ kind: 'fim_vencido', iniciativas: [iniciativas[0]] });
  expect(comecePorAqui({ ...base, marcos: [], atrasadas: [], semMarco: [iniciativas[1]] })).toMatchObject({ kind: 'sem_marco' });
  const semData = { id: 's', iniciativa_id: 'a', nome: 'S', status: 'previsto' } as Marco;
  expect(comecePorAqui({ ...base, marcos: [semData], atrasadas: [], semMarco: [] })).toMatchObject({ kind: 'sem_data' });
  // Nada vencido e nada em branco: não há o que recomendar, e a faixa some.
  const prox = { id: 'p', iniciativa_id: 'a', nome: 'P', status: 'previsto', data_plano_original: '2027-01-01' } as Marco;
  expect(comecePorAqui({ ...base, marcos: [prox], atrasadas: [], semMarco: [] })).toBeNull();
});
it('marco sem data oferece "definir data" na linha e abre o modal do marco', () => {
  const comMarco = { ...pf, portfolio: { ...pf.portfolio, marcos: [{ id: 'm1', iniciativa_id: 'a', nome: 'Entrega X', status: 'previsto', data_plano_original: null, data_plano_atual: null, version: 1 }] } } as unknown as UsePortfolio;
  render(<IniciativasTab riscos={[]} pf={comMarco} selecionada={null} onSelecionar={vi.fn()} onAbrirRisco={vi.fn()} />);
  const links = screen.getAllByRole('button', { name: /definir data/ });
  fireEvent.click(links[0]);
  expect(screen.getByRole('dialog')).toBeTruthy();
});

describe('Lote 4: visões, KR que move e replanejar em lote', () => {
  // Relógio parado só no Date: o fim vencido depende do dia.
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-20T12:00:00')); });
  afterEach(() => { vi.useRealTimers(); });

  const krs = [{ id: 'k1', objetivo_id: 'o', titulo: 'Ruptura', version: 1 }] as Kr[];
  const lote = [
    { id: 'x', nome: 'Vencida com KR', objetivo_id: 'o', kr_id: 'k1', dono_id: 'p', fonte: 'risco', status: 'em_execucao', fim_plano_original: '2026-12-18', fim_plano_atual: null, version: 3 },
    { id: 'y', nome: 'Vencida sem KR', objetivo_id: 'o', kr_id: null, dono_id: 'p', fonte: 'risco', status: 'em_execucao', fim_plano_original: '2026-11-01', fim_plano_atual: '2026-12-01', version: 7 },
    { id: 'z', nome: 'No prazo', objetivo_id: 'o', kr_id: null, dono_id: 'p', fonte: 'risco', status: 'backlog', fim_plano_original: '2027-03-01', fim_plano_atual: null, version: 1 },
  ] as Iniciativa[];
  const marcos = [{ id: 'm1', iniciativa_id: 'x', nome: 'Piloto', status: 'previsto', data_plano_original: '2026-12-10', data_plano_atual: null, version: 2 }] as Marco[];

  function montar(recorte: ContextType<typeof RecorteContext> = null, iniciativas = lote) {
    const replanejar = vi.fn(async () => true);
    const pfLote = {
      ...pf, replanejar, patchEntidade: vi.fn(async () => true), error: null,
      portfolio: { ...pf.portfolio, objetivos: [{ id: 'o', descricao: 'Disponibilidade', status: 'ativo' }], iniciativas, marcos, krs },
    } as unknown as UsePortfolio;
    render(
      <RecorteContext.Provider value={recorte}>
        <IniciativasTab riscos={[]} pf={pfLote} selecionada={null} onSelecionar={vi.fn()} onAbrirRisco={vi.fn()} />
      </RecorteContext.Provider>,
    );
    return { replanejar, pfLote };
  }
  const nomes = () => ['Vencida com KR', 'Vencida sem KR', 'No prazo'].filter(n => screen.queryByRole('button', { name: n }));

  it('as visões contam e recortam pela mesma regra', () => {
    montar();
    const visoes = screen.getByRole('group', { name: 'Visões salvas' });
    expect(within(visoes).getByRole('button', { name: /Fim vencido/ }).textContent).toContain('2');
    expect(within(visoes).getByRole('button', { name: /Sem KR/ }).textContent).toContain('2');
    fireEvent.click(within(visoes).getByRole('button', { name: /Fim vencido/ }));
    expect(nomes()).toEqual(['Vencida com KR', 'Vencida sem KR']);
    fireEvent.click(within(visoes).getByRole('button', { name: /Sem KR/ }));
    expect(nomes()).toEqual(['Vencida sem KR', 'No prazo']);
    fireEvent.click(within(visoes).getByRole('button', { name: /^Todas/ }));
    expect(nomes()).toHaveLength(3);
  });

  it('a linha diz o KR que move e o fim vencido, e "escolher" abre o vínculo', () => {
    const { pfLote } = montar();
    expect(screen.getByText('Move KR 1 · Ruptura')).toBeTruthy();
    expect(screen.getByText(/venceu há 2 dias/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Não move KR · escolher →' })[0]);
    const modal = screen.getByRole('dialog', { name: /Escolher o KR/ });
    fireEvent.click(within(modal).getByLabelText(/KR 1 · Ruptura/));
    fireEvent.click(within(modal).getByRole('button', { name: 'Vincular' }));
    expect(pfLote.patchEntidade).toHaveBeenCalledWith('iniciativas', expect.any(String), { kr_id: 'k1', objetivo_id: 'o' }, expect.any(Number));
  });

  it('a faixa pede o replanejamento, logo abaixo do cabeçalho, e a barra não repete o botão', () => {
    montar();
    const faixa = screen.getByRole('note');
    expect(document.querySelector('.page-bar')!.nextElementSibling).toBe(faixa);
    expect(faixa.textContent).toContain('replaneje as 2 iniciativas com o fim vencido: um motivo só, com todas as datas na mesma grade.');
    expect(screen.queryByRole('button', { name: /Replanejar em lote/ })).toBeNull();

    // Recorte: o lote passa a ser outro, e o botão volta à barra com a contagem dele.
    fireEvent.click(within(screen.getByRole('group', { name: 'Visões salvas' })).getByRole('button', { name: /Sem KR/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar em lote · 1' }));
    const modal = screen.getByRole('dialog', { name: 'Replanejar em lote' });
    expect(within(modal).getByRole('checkbox', { name: 'Vencida sem KR' })).toBeTruthy();
    expect(within(modal).queryByRole('checkbox', { name: 'Vencida com KR' })).toBeNull();
  });

  it('com o recorte do Painel no lugar da faixa, o botão do lote volta à barra', () => {
    montar({ texto: 'Iniciativa parada: 2', limpar: vi.fn() });
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByRole('button', { name: 'Replanejar em lote · 2' })).toBeTruthy();
  });

  it('com uma vencida só, a faixa diz qual é e há quanto tempo', () => {
    montar(null, [lote[0], lote[2]]);
    expect(screen.getByRole('note').textContent).toContain('replaneje Vencida com KR: o fim venceu há 2 dias.');
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar' }));
    expect(screen.getByRole('dialog', { name: 'Replanejar em lote' })).toBeTruthy();
  });

  it('replanejar em lote manda só o que mudou, com um motivo', async () => {
    const { replanejar } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar as 2' }));
    const modal = screen.getByRole('dialog', { name: 'Replanejar em lote' });
    const salvar = within(modal).getByRole('button', { name: 'Replanejar' }) as HTMLButtonElement;
    fireEvent.change(within(modal).getByLabelText('Novo fim de Vencida com KR'), { target: { value: '2027-02-28' } });
    fireEvent.change(within(modal).getByLabelText('Nova data de Piloto'), { target: { value: '2027-01-31' } });
    expect(salvar.disabled).toBe(true);
    fireEvent.change(within(modal).getByLabelText('Motivo do replanejamento'), { target: { value: 'Fornecedor atrasou' } });
    expect(salvar.disabled).toBe(false);
    fireEvent.click(salvar);
    await waitFor(() => expect(replanejar).toHaveBeenCalledWith({
      motivo: 'Fornecedor atrasou',
      iniciativas: [{ id: 'x', version: 3, fim_plano_atual: '2027-02-28' }],
      marcos: [{ id: 'm1', version: 2, data_plano_atual: '2027-01-31' }],
    }));
  });

  it('"Mesmo fim" preenche as marcadas e desmarcar tira do lote', async () => {
    const { replanejar } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar as 2' }));
    const modal = screen.getByRole('dialog', { name: 'Replanejar em lote' });
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Vencida com KR' }));
    fireEvent.change(within(modal).getByLabelText('Mesmo fim para as marcadas'), { target: { value: '2027-03-31' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Aplicar' }));
    fireEvent.change(within(modal).getByLabelText('Motivo do replanejamento'), { target: { value: 'Escopo' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Replanejar' }));
    await waitFor(() => expect(replanejar).toHaveBeenCalledWith({
      motivo: 'Escopo', iniciativas: [{ id: 'y', version: 7, fim_plano_atual: '2027-03-31' }], marcos: [],
    }));
  });
});
