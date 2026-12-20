// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { IniciativaModal } from './IniciativaModal';
import type { Iniciativa, Kr, Objetivo } from '../../types';

afterEach(() => { cleanup(); });

const objetivos = [
  { id: 'o1', descricao: 'Disponibilidade', status: 'ativo' },
  { id: 'o2', descricao: 'Margem', status: 'ativo' },
] as Objetivo[];
const krs = [
  { id: 'k1', objetivo_id: 'o1', titulo: 'Ruptura' },
  { id: 'k2', objetivo_id: 'o2', titulo: 'Margem bruta' },
] as Kr[];
const ini = {
  id: 'i', objetivo_id: 'o1', kr_id: 'k1', nome: 'Rever pedidos', descricao: '', vetor: '', fonte: '', dono_id: null,
  recurso: '', esforco: null, impacto2: null, gravidade: null, esforco_dias: null, impacto_rs: null, confianca_impacto: '',
  inicio: null, fim_plano_original: '2026-12-18', fim_plano_atual: null, fim_real: null, motivo_replanejamento: '',
  status: 'backlog', resultado: '', obs: '', version: 4,
} as unknown as Iniciativa;

function montar() {
  const onSalvar = vi.fn(async (_dados: Record<string, unknown>) => true);
  render(<IniciativaModal iniciativa={ini} objetivos={objetivos} krs={krs} pessoas={[]} qtdMarcos={1} onSalvar={onSalvar} onClose={vi.fn()} />);
  return { onSalvar, salvar: () => screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement };
}

it('o KR só oferece os do objetivo, e trocar o objetivo solta o KR', () => {
  montar();
  const kr = screen.getByLabelText('KR que move') as HTMLSelectElement;
  expect(kr.value).toBe('k1');
  expect([...kr.options].map(o => o.textContent)).toEqual(['Não move nenhum KR', 'KR 1 · Ruptura']);
  fireEvent.change(screen.getByLabelText('Objetivo'), { target: { value: 'o2' } });
  expect((screen.getByLabelText('KR que move') as HTMLSelectElement).value).toBe('');
});

it('mudar o fim já planejado pede o motivo, e ele viaja junto', async () => {
  const { onSalvar, salvar } = montar();
  expect(screen.queryByLabelText('Motivo do replanejamento')).toBeNull();
  fireEvent.change(screen.getByLabelText('Fim planejado (atual)'), { target: { value: '2027-02-28' } });
  expect(salvar().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Motivo do replanejamento'), { target: { value: 'Escopo cresceu' } });
  expect(salvar().disabled).toBe(false);
  fireEvent.click(salvar());
  await waitFor(() => expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({
    fim_plano_atual: '2027-02-28', motivo_replanejamento: 'Escopo cresceu', kr_id: 'k1',
  })));
});

it('sem mudar o fim, o motivo não vai (não apaga o da vez anterior)', async () => {
  const { onSalvar, salvar } = montar();
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Rever pedidos de compra' } });
  fireEvent.click(salvar());
  await waitFor(() => expect(onSalvar).toHaveBeenCalled());
  expect(onSalvar.mock.calls[0][0]).not.toHaveProperty('motivo_replanejamento');
});

it('iniciativa em execução sem marco continua editável enquanto o status não muda', async () => {
  const onSalvar = vi.fn(async (_dados: Record<string, unknown>) => true);
  const emExecucao = { ...ini, status: 'em_execucao' } as Iniciativa;
  render(<IniciativaModal iniciativa={emExecucao} objetivos={objetivos} krs={krs} pessoas={[]} qtdMarcos={0} onSalvar={onSalvar} onClose={vi.fn()} />);
  const salvar = screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement;
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Rever pedidos de compra' } });
  expect(salvar.disabled).toBe(false);
  fireEvent.click(salvar);
  await waitFor(() => expect(onSalvar).toHaveBeenCalled());
});

it('replanejar com o original vazio guarda o fim que vigorava como original', async () => {
  const onSalvar = vi.fn(async (_dados: Record<string, unknown>) => true);
  const semOriginal = { ...ini, fim_plano_original: null, fim_plano_atual: '2026-09-30' } as unknown as Iniciativa;
  render(<IniciativaModal iniciativa={semOriginal} objetivos={objetivos} krs={krs} pessoas={[]} qtdMarcos={1} onSalvar={onSalvar} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Fim planejado (atual)'), { target: { value: '2026-12-31' } });
  fireEvent.change(screen.getByLabelText('Motivo do replanejamento'), { target: { value: 'Fornecedor atrasou' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({
    fim_plano_atual: '2026-12-31', fim_plano_original: '2026-09-30',
  })));
});
