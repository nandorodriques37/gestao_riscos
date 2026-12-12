// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { Editor } from '@tiptap/react';
import type { Nota, Pessoa, StoredTask } from '../../types';
import { EditorNota } from './EditorNota';
import type { ContextoTarefasNota } from './TarefasNotaContext';

const NOTA_ID = '11111111-1111-4111-8111-111111111111';
const TAREFA_ID = '22222222-2222-4222-8222-222222222222';
const OUTRA_ID = '33333333-3333-4333-8333-333333333333';

const chip = (tarefaId: string, dono = 'Ana Souza') => ({ type: 'tarefaChip', attrs: { tarefaId, dono } });
const paragrafo = (texto: string, ...extra: object[]) => ({
  type: 'paragraph',
  content: [{ type: 'text', text: texto }, ...extra],
});
const docDe = (...blocos: object[]) => JSON.stringify({ type: 'doc', content: blocos });

function nota(conteudo: string): Nota {
  return {
    id: NOTA_ID, titulo: 'Pauta', conteudo, fixada: false, autor: 'Ana', editado_por: 'Ana',
    vinculo_tipo: '', vinculo_id: null,
    version: 1, updated_at: '2026-10-14T12:00:00Z', created_at: '2026-10-01T12:00:00Z',
  } as Nota;
}

const ana = { id: 'p-ana', nome: 'Ana Souza', ativo: true } as Pessoa;
const bia = { id: 'p-bia', nome: 'Bia Lima', ativo: true } as Pessoa;

function tarefa(id: string, status: string): StoredTask {
  return { id, tarefa: 'x', status, version: 1 } as StoredTask;
}

function contexto(sobra: Partial<ContextoTarefasNota> = {}): ContextoTarefasNota {
  return {
    tarefas: [], carregando: false, pessoas: [ana, bia],
    criarTarefa: vi.fn(async dados => ({ ...tarefa(OUTRA_ID, 'A fazer'), ...dados }) as StoredTask),
    ...sobra,
  };
}

function editorDe(container: HTMLElement): Editor {
  const el = container.querySelector('.nota-doc') as (HTMLElement & { editor?: Editor }) | null;
  if (!el?.editor) throw new Error('editor não montou');
  return el.editor;
}

async function aposCriar() {
  await act(async () => { await new Promise(r => setTimeout(r, 10)); });
}

beforeAll(() => {
  const vazio = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
  Range.prototype.getBoundingClientRect = vazio;
  Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () { /* nada */ } }) as unknown as DOMRectList;
  if (!document.elementFromPoint) document.elementFromPoint = () => null;
});
afterEach(() => { cleanup(); });

it('o chip lê o estado vivo da tarefa: aberta, concluída, removida', async () => {
  const conteudo = docDe(
    paragrafo('Ligar ', chip(TAREFA_ID)),
    paragrafo('Cobrar ', chip(OUTRA_ID, 'Bia Lima')),
    paragrafo('Sumiu ', chip('44444444-4444-4444-8444-444444444444')),
  );
  const ctx = contexto({ tarefas: [tarefa(TAREFA_ID, 'Em andamento'), tarefa(OUTRA_ID, 'Concluída')] });
  const { container } = render(<EditorNota nota={nota(conteudo)} recarregar={0} onChange={vi.fn()} tarefas={ctx} />);
  await aposCriar();
  const chips = [...container.querySelectorAll('.nota-tarefa-chip')];
  expect(chips.map(c => c.getAttribute('data-estado'))).toEqual(['aberta', 'concluida', 'removida']);
  expect(chips[0].textContent).toContain('tarefa · Ana');
  expect(chips[0].getAttribute('href')).toBe(`#tab=tarefas&tarefa=${TAREFA_ID}`);
  expect(chips[2].textContent).toContain('tarefa removida');
});

it('enquanto as tarefas carregam, o chip não diz "removida"', async () => {
  const { container } = render(
    <EditorNota nota={nota(docDe(paragrafo('Ligar ', chip(TAREFA_ID))))} recarregar={0} onChange={vi.fn()} tarefas={contexto({ carregando: true })} />,
  );
  await aposCriar();
  expect(container.querySelector('.nota-tarefa-chip')?.getAttribute('data-estado')).toBe('carregando');
});

async function abrirPopover(onChange = vi.fn(), ctx = contexto()) {
  const r = render(<EditorNota nota={nota(docDe(paragrafo('Ligar para o fornecedor')))} recarregar={0} onChange={onChange} tarefas={ctx} />);
  await aposCriar();
  const editor = editorDe(r.container);
  act(() => { editor.commands.focus('end'); });
  const botao = await screen.findByRole('button', { name: 'Virar tarefa' });
  fireEvent.click(botao);
  return { ...r, editor, onChange, ctx, dialogo: await screen.findByRole('dialog', { name: 'Virar tarefa' }) };
}

it('Virar tarefa: cria pelo servidor e põe o chip no fim do item, sem mexer no texto', async () => {
  const { dialogo, editor, ctx, onChange } = await abrirPopover();
  fireEvent.change(within(dialogo).getByLabelText('Dono'), { target: { value: 'p-ana' } });
  fireEvent.change(within(dialogo).getByLabelText('Prazo'), { target: { value: '2026-12-20' } });
  expect((within(dialogo).getByLabelText('Fila') as HTMLSelectElement).value).toBe('proximo');
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Criar tarefa' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(ctx.criarTarefa).toHaveBeenCalledWith({
    tarefa: 'Ligar para o fornecedor', fila: 'proximo', dono_id: 'p-ana', prazo: '2026-12-20',
  });
  const primeiro = editor.getJSON().content?.[0]?.content ?? [];
  expect(primeiro[0]).toMatchObject({ type: 'text', text: 'Ligar para o fornecedor' });
  expect(primeiro[1]).toMatchObject({ type: 'tarefaChip', attrs: { tarefaId: OUTRA_ID, dono: 'Ana Souza' } });
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  expect(onChange.mock.calls.at(-1)?.[0]).toContain('tarefaChip');
  // Um item, uma tarefa: com o chip, a ação some.
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Virar tarefa' })).toBeNull());
});

it('dono e prazo são obrigatórios: sem eles nada é criado', async () => {
  const { dialogo, ctx } = await abrirPopover();
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Criar tarefa' }));
  expect(within(dialogo).getAllByRole('alert').map(a => a.textContent)).toEqual([
    'Escolha quem responde por ela.',
    'Diga até quando.',
  ]);
  expect(ctx.criarTarefa).not.toHaveBeenCalled();
});

it('recusa 422 do servidor aparece com o texto dele e nenhum chip é criado', async () => {
  const criarTarefa = vi.fn().mockRejectedValue(new Error('O Agora de Ana já tem 3 tarefas. Passe uma para Próximo.'));
  const { dialogo, editor, onChange } = await abrirPopover(vi.fn(), contexto({ criarTarefa }));
  fireEvent.change(within(dialogo).getByLabelText('Dono'), { target: { value: 'p-ana' } });
  fireEvent.change(within(dialogo).getByLabelText('Prazo'), { target: { value: '2026-12-20' } });
  fireEvent.change(within(dialogo).getByLabelText('Fila'), { target: { value: 'agora' } });
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Criar tarefa' }));

  expect((await within(dialogo).findByRole('alert')).textContent).toBe('O Agora de Ana já tem 3 tarefas. Passe uma para Próximo.');
  expect(screen.getByRole('dialog', { name: 'Virar tarefa' })).toBeTruthy();
  expect(JSON.stringify(editor.getJSON())).not.toContain('tarefaChip');
  expect(onChange).not.toHaveBeenCalled();
  // O formulário continua como estava: dá para trocar a fila e tentar de novo.
  expect((within(dialogo).getByLabelText('Fila') as HTMLSelectElement).value).toBe('agora');
});

it('sem o contexto de tarefas a ação não existe', async () => {
  const r = render(<EditorNota nota={nota(docDe(paragrafo('Ligar')))} recarregar={0} onChange={vi.fn()} />);
  await aposCriar();
  act(() => { editorDe(r.container).commands.focus('end'); });
  await screen.findByRole('button', { name: 'Inserir bloco abaixo' });
  expect(screen.queryByRole('button', { name: 'Virar tarefa' })).toBeNull();
});
