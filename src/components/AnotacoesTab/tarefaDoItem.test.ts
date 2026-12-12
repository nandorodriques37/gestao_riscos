import { describe, expect, it } from 'vitest';
import { getSchema, type JSONContent } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import type { Node as NoPM } from '@tiptap/pm/model';
import { TarefaChip } from './tarefaChip';
import { acharAlvo, alvoDaTarefa } from './tarefaDoItem';
import { blocoEm } from './moverBloco';

const schema = getSchema([
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TarefaChip,
]);

const t = (texto: string): JSONContent => ({ type: 'text', text: texto });
const chip: JSONContent = { type: 'tarefaChip', attrs: { tarefaId: '22222222-2222-4222-8222-222222222222', dono: 'Ana' } };
const p = (...c: JSONContent[]): JSONContent => ({ type: 'paragraph', content: c });
const li = (...c: JSONContent[]): JSONContent => ({ type: 'listItem', content: [p(...c)] });
const ul = (...itens: JSONContent[]): JSONContent => ({ type: 'bulletList', content: itens });
const tarefaItem = (texto: string): JSONContent => ({ type: 'taskItem', attrs: { checked: false }, content: [p(t(texto))] });
const docDe = (...b: JSONContent[]): NoPM => schema.nodeFromJSON({ type: 'doc', content: b });

describe('alvoDaTarefa', () => {
  it('parágrafo solto: texto do bloco e chip no fim do conteúdo', () => {
    const doc = docDe(p(t('Ligar para o fornecedor')));
    const alvo = alvoDaTarefa(blocoEm(doc, 0));
    expect(alvo).toEqual({ pos: 0, texto: 'Ligar para o fornecedor', posChip: 1 + 'Ligar para o fornecedor'.length });
  });

  it('item de lista e item de tarefa: o chip entra no parágrafo de dentro', () => {
    const doc = docDe(ul(li(t('Um')), li(t('Dois'))), { type: 'taskList', content: [tarefaItem('Três')] });
    let achados = 0;
    doc.descendants((no, pos) => {
      if (no.type.name !== 'listItem' && no.type.name !== 'taskItem') return true;
      const alvo = alvoDaTarefa({ pos, no })!;
      expect(alvo.posChip).toBe(pos + 2 + no.firstChild!.content.size);
      achados += 1;
      return true;
    });
    expect(achados).toBe(3);
  });

  it('não serve: bloco vazio, título, lista inteira e item que já tem chip', () => {
    const doc = docDe(
      p(),
      { type: 'heading', attrs: { level: 2 }, content: [t('Título')] },
      ul(li(t('Item'))),
      p(t('Já virou '), chip),
    );
    const blocos: NoPM[] = [];
    doc.forEach(no => blocos.push(no));
    let pos = 0;
    const resultados = blocos.map(no => {
      const r = alvoDaTarefa({ pos, no });
      pos += no.nodeSize;
      return r;
    });
    expect(resultados).toEqual([null, null, null, null]);
    expect(alvoDaTarefa(null)).toBeNull();
  });

  it('o texto ignora o chip e espaços repetidos', () => {
    const doc = docDe(p(t('  Cobrar   a  Bia ')));
    expect(alvoDaTarefa(blocoEm(doc, 0))?.texto).toBe('Cobrar a Bia');
  });
});

describe('acharAlvo', () => {
  it('onde estava; se o item andou, o primeiro sem chip com o mesmo texto; senão nada', () => {
    const antes = docDe(p(t('Alfa')), p(t('Ligar')));
    expect(acharAlvo(antes, 6, 'Ligar')?.pos).toBe(6);
    // Um parágrafo novo no topo desloca tudo: a posição velha caiu em outro texto.
    const depois = docDe(p(t('Novo')), p(t('Alfa')), p(t('Ligar')));
    expect(acharAlvo(depois, 6, 'Ligar')?.texto).toBe('Ligar');
    expect(acharAlvo(depois, 6, 'Ligar')?.pos).toBeGreaterThan(6);
    // O item já tem tarefa (outro chip entrou): nenhum alvo, nada de segundo chip.
    const comChip = docDe(p(t('Ligar '), chip));
    expect(acharAlvo(comChip, 0, 'Ligar')).toBeNull();
  });
});
