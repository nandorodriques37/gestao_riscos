// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IniciativasTab } from './IniciativasTab';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { Iniciativa, Marco } from '../../types';
import { proximoMarco, comecePorAqui } from './iniciativasUi';
import { formaDoMarco } from '../../lib/marcos';
vi.mock('../common/Historico', () => ({ Historico: () => null }));
beforeEach(() => { sessionStorage.clear(); vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const iniciativas = [
  { id: 'a', nome: 'Reformular BI de rupturas', objetivo_id: 'o', dono_id: 'p', fonte: 'risco', status: 'em_execucao' },
  { id: 'b', nome: 'Rever pedidos', objetivo_id: 'o', dono_id: 'p', fonte: 'risco', status: 'concluida' },
] as Iniciativa[];
const pf = { portfolio: { iniciativas, objetivos: [{ id: 'o', descricao: 'Disponibilidade' }], pessoas: [{ id: 'p', nome: 'Ana' }], marcos: [], acoes_risco: [] }, loading: false } as unknown as UsePortfolio;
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
it('comece por aqui: vencido primeiro, depois sem marco, sem data e próximo', () => {
  const base = { iniciativas, hoje: '2026-12-12' };
  const venc = { id: 'v', iniciativa_id: 'a', nome: 'Vencido', status: 'previsto', data_plano_original: '2026-12-02' } as Marco;
  const r = comecePorAqui({ ...base, marcos: [venc], atrasadas: [iniciativas[0]], semMarco: [iniciativas[1]] });
  expect(r).toMatchObject({ kind: 'atrasada', dias: 10 });
  expect(comecePorAqui({ ...base, marcos: [], atrasadas: [], semMarco: [iniciativas[1]] })).toMatchObject({ kind: 'sem_marco' });
  const semData = { id: 's', iniciativa_id: 'a', nome: 'S', status: 'previsto' } as Marco;
  expect(comecePorAqui({ ...base, marcos: [semData], atrasadas: [], semMarco: [] })).toMatchObject({ kind: 'sem_data' });
  const prox = { id: 'p', iniciativa_id: 'a', nome: 'P', status: 'previsto', data_plano_original: '2027-01-01' } as Marco;
  expect(comecePorAqui({ ...base, marcos: [prox], atrasadas: [], semMarco: [] })).toMatchObject({ kind: 'proximo', data: '2027-01-01' });
  expect(comecePorAqui({ ...base, marcos: [], atrasadas: [], semMarco: [] })).toBeNull();
});
it('marco sem data oferece "definir data" na linha e abre o modal do marco', () => {
  const comMarco = { ...pf, portfolio: { ...pf.portfolio, marcos: [{ id: 'm1', iniciativa_id: 'a', nome: 'Entrega X', status: 'previsto', data_plano_original: null, data_plano_atual: null, version: 1 }] } } as unknown as UsePortfolio;
  render(<IniciativasTab riscos={[]} pf={comMarco} selecionada={null} onSelecionar={vi.fn()} onAbrirRisco={vi.fn()} />);
  const links = screen.getAllByRole('button', { name: /definir data/ });
  fireEvent.click(links[0]);
  expect(screen.getByRole('dialog')).toBeTruthy();
});
