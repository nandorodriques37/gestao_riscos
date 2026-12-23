// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EditModal } from './EditModal';
import type { Iniciativa, StoredRiskRecord } from '../../types';
import type { RiscoSalvo, SalvarRiscoPedido } from '../../lib/portfolioApi';
vi.mock('../common/Historico', () => ({ Historico: () => null }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const record: StoredRiskRecord = {
  id: 'risk-1', version: 1, area: 'Operações', rotina: '', categoria: '', risco: 'Falha original', resposta: 'Mitigar',
  probab: 3, impact: 4, acoes: '', acoes_itens: [], resultado: '', esforco: null, impacto2: null, gravidade: null,
  recurso: '', responsavel: '', status: '', obs: '', exposicao_rs: null, causa_raiz: '', situacao: 'validado', data_situacao: null,
};
function props() {
  return { record, onCommit: vi.fn<(p: SalvarRiscoPedido) => Promise<RiscoSalvo | null>>().mockResolvedValue(null),
    onClose: vi.fn(), onDelete: vi.fn(), onAbrirIniciativa: vi.fn(), onPromoverAcao: vi.fn(),
    areaOptions: [], rotinaOptions: [], categoriaOptions: [], recursoOptions: [], responsavelOptions: [],
    acoesVinculadas: [], pessoas: [], objetivos: [],
    iniciativas: [{ id: 'i1', nome: 'Revisão de controles', status: 'backlog', dono_id: null, objetivo_id: null } as Iniciativa] };
}
it('falha mantém rascunho e versão-base; reenvio conserva a chave da operação', async () => {
  const p = props(), { rerender } = render(<EditModal {...p} />);
  fireEvent.change(screen.getByDisplayValue('Falha original'), { target: { value: 'Meu rascunho' } });
  rerender(<EditModal {...p} record={{ ...record, version: 5, risco: 'Outra edição' }} />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Salvar e fechar' })));
  expect(p.onCommit.mock.calls[0][0]).toMatchObject({ expectedVersion: 1, patch: { risco: 'Meu rascunho' } });
  expect(p.onClose).not.toHaveBeenCalled(); expect(screen.getByDisplayValue('Meu rascunho')).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Salvar' })));
  expect(p.onCommit.mock.calls[0][0].chave).toBe(p.onCommit.mock.calls[1][0].chave);
});
it('Cancelar permite continuar editando ou descartar, sem salvamento oculto', async () => {
  const p = props(), confirm = vi.spyOn(window, 'confirm');
  render(<EditModal {...p} />);
  fireEvent.change(screen.getByDisplayValue('Falha original'), { target: { value: 'Rascunho' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar editando' }));
  expect(p.onClose).not.toHaveBeenCalled(); expect(screen.getByDisplayValue('Rascunho')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Descartar rascunho' })));
  expect(p.onClose).toHaveBeenCalledOnce();
  expect(p.onCommit).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
});
it('Cancelar sem alteração fecha direto, sem diálogo', async () => {
  const p = props();
  render(<EditModal {...p} />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar' })));
  expect(p.onClose).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button', { name: 'Continuar editando' })).toBeNull();
});
it('plano antigo diz o que salvar faz com ele, sem citar uma tela que não existe mais', () => {
  const aviso = () => screen.getByText(/Este plano ainda está só dentro do registro/).textContent;
  const item = (id: string) => ({ id, descricao: `Ação ${id}`, responsavel: '', prazo: '', status: 'A fazer' as const });
  const { unmount } = render(<EditModal {...props()} record={{ ...record, acoes: 'Conferir estoque' }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Tratamento' }));
  expect(aviso()).toBe(
    'Este plano ainda está só dentro do registro. Salvar grava esta ação; até lá, o risco aparece como sem tratamento.',
  );
  unmount();
  render(<EditModal {...props()} record={{ ...record, acoes_itens: [item('a'), item('b')] }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Tratamento' }));
  expect(aviso()).toBe(
    'Este plano ainda está só dentro do registro. Salvar grava estas 2 ações uma a uma; até lá, o risco aparece como sem tratamento.',
  );
});
it('vincula iniciativa existente junto com a nova ação e bloqueia duplo salvamento', async () => {
  const p = props(); let finish!: (value: RiscoSalvo | null) => void;
  p.onCommit.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<EditModal {...p} />);
  fireEvent.click(screen.getByRole('button', { name: 'Tratamento' }));
  fireEvent.click(screen.getByRole('button', { name: '+ Adicionar ação' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Ação 1' }), { target: { value: 'Conferir processo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Vincular a uma iniciativa' }));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar iniciativa' }), { target: { value: 'revisao' } });
  fireEvent.click(screen.getByRole('button', { name: /Revisão de controles/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Salvando…' }));
  expect(p.onCommit).toHaveBeenCalledOnce();
  expect(p.onCommit.mock.calls[0][0].atual[0]).toMatchObject({ iniciativa_id: 'i1', descricao: 'Conferir processo' });
  expect(screen.getByRole('textbox', { name: 'Ação 1' }).matches(':disabled')).toBe(true);
  await act(async () => finish(null));
  expect(screen.getByDisplayValue('Conferir processo')).toBeTruthy();
});
it('cria iniciativa somente depois de receber o ID da ação salva', async () => {
  const p = props();
  p.onCommit.mockImplementation(async pedido => ({ record: { ...record, version: 2 }, acoes: [],
    plano: { linhas: [{ ...pedido.atual[0], id: 'id-confirmado', nova: false, version: 1 }], criadas: 1, atualizadas: 0, removidas: 0, pessoasCriadas: [], resumo: 'Nova ação', erros: [] } }));
  render(<EditModal {...p} />);
  fireEvent.click(screen.getByRole('button', { name: 'Tratamento' }));
  fireEvent.click(screen.getByRole('button', { name: '+ Adicionar ação' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Ação 1' }), { target: { value: 'Nova ação' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Salvar ação e criar iniciativa' })));
  expect(p.onPromoverAcao).toHaveBeenCalledWith('id-confirmado');
});
it('chama o registro de risco, como o resto do app, e o botão cheio é o que salva e fecha', () => {
  render(<EditModal {...props()} />);
  expect(screen.getByRole('dialog', { name: 'Editar risco' }).querySelector('.modal-title')?.textContent).toBe('Editar risco');
  expect(screen.getByRole('button', { name: 'Excluir risco' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Fechar' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Salvar e fechar' }).className).toContain('modal-btn-save');
  expect(screen.getByRole('button', { name: 'Salvar' }).className).not.toContain('modal-btn-save');
});
it.each([
  ['Resumo', ['Área', 'Rotina', 'Categoria', 'Risco', 'Resposta', 'Probabilidade (0-5)', 'Impacto (0-5)',
    'Exposição (R$)', 'Situação', 'Causa raiz']],
  ['Tratamento', ['Responsável', 'Prazo', 'Status', 'Resultado Esperado', 'Esforço (0-5)', 'Impacto (0-5)', 'Gravidade (0-5)',
    'Recurso', 'Responsável', 'Status', 'Observação']],
])('em %s, o nome escrito em cima do campo é o rótulo dele', (aba, nomes) => {
  const item = { id: 'a', descricao: 'Conferir estoque', responsavel: '', prazo: '', status: 'A fazer' as const };
  render(<EditModal {...props()} record={{ ...record, acoes_itens: [item] }} />);
  fireEvent.click(screen.getByRole('button', { name: aba }));
  const campos = [...screen.getByRole('dialog').querySelectorAll<HTMLInputElement>('input, select, textarea')]
    // A descrição da ação não tem nome escrito em cima: ela é o cartão "Ação 1".
    .filter(c => !c.closest('[hidden]') && !c.matches('.acao-descricao'));
  expect(campos.map(c => c.labels?.[0]?.textContent)).toEqual(nomes);
});
