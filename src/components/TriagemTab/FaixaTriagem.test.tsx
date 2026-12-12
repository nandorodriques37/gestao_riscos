// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { AcaoRisco } from '../../types';
import { FaixaTriagem } from './FaixaTriagem';

afterEach(cleanup);

const acao = (o: Partial<AcaoRisco>): AcaoRisco => ({
  id: Math.random().toString(), risco_id: null, iniciativa_id: null, descricao: 'x', dono_id: null, prazo: null,
  indicador_sucesso: '', status: 'aberta', triagem: 'acao', version: 1, updated_at: '', ...o,
});
const pf = (acoes: AcaoRisco[]) => ({ portfolio: { acoes_risco: acoes } }) as never;

it('fila zerada: não renderiza nada', () => {
  const { container } = render(<FaixaTriagem pf={pf([acao({}), acao({ triagem: 'rotina' })])} />);
  expect(container.firstChild).toBeNull();
});

it('com itens novos, conta e leva à Triagem por link direto', () => {
  render(<FaixaTriagem pf={pf([acao({ triagem: '' }), acao({ triagem: '' }), acao({})])} />);
  expect(screen.getByRole('status').textContent).toContain('2 itens do plano antigo esperam destino: ação, iniciativa ou rotina.');
  expect(screen.getByRole('link', { name: 'Classificar' }).getAttribute('href')).toBe('#tab=triagem');
});

it('singular, e promoção pendente também chama', () => {
  render(<FaixaTriagem pf={pf([acao({ triagem: '' }), acao({ triagem: 'iniciativa' })])} />);
  const t = screen.getByRole('status').textContent ?? '';
  expect(t).toContain('1 item do plano antigo espera destino');
  expect(t).toContain('1 item classificado como iniciativa ainda não virou iniciativa');
});
