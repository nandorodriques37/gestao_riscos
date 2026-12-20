// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ReplanejarModal } from './ReplanejarModal';
import type { Iniciativa, Marco } from '../../types';

afterEach(() => { cleanup(); });

const x = { id: 'x', nome: 'Rever pedidos', objetivo_id: 'o', status: 'em_execucao', fim_plano_original: '2026-12-18', fim_plano_atual: null, version: 3 } as unknown as Iniciativa;
const y = { id: 'y', nome: 'Curva ABC', objetivo_id: 'o', status: 'em_execucao', fim_plano_original: '2026-12-01', fim_plano_atual: null, version: 5 } as unknown as Iniciativa;

it('envia a versão da abertura: o polling no meio não apaga o conflito nem a linha', async () => {
  const onReplanejar = vi.fn(async () => true);
  const props = { marcos: [] as Marco[], hoje: '2026-12-20', onReplanejar, onClose: vi.fn() };
  const { rerender } = render(<ReplanejarModal iniciativas={[x, y]} {...props} />);
  fireEvent.change(screen.getByLabelText('Novo fim de Curva ABC'), { target: { value: '2027-01-31' } });
  fireEvent.change(screen.getByLabelText('Motivo do replanejamento'), { target: { value: 'Fornecedor atrasou' } });
  // Outra pessoa replanejou "Curva ABC": o polling traz a versão nova e ela sai do lote.
  rerender(<ReplanejarModal iniciativas={[x]} {...props} />);
  expect(screen.getByLabelText('Novo fim de Curva ABC')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Replanejar' }));
  await waitFor(() => expect(onReplanejar).toHaveBeenCalledWith({
    motivo: 'Fornecedor atrasou', iniciativas: [{ id: 'y', version: 5, fim_plano_atual: '2027-01-31' }], marcos: [],
  }));
});
