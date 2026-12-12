// O chip "tarefa · Fulano" dentro do texto de uma página. É um nó inline
// atômico que guarda SÓ o id da tarefa e o nome do dono no momento em que ela
// foi criada: o estado (aberta, concluída) é lido da tarefa de verdade, a cada
// render (`TarefaChipView`), e nunca copiado para o documento — copiar
// congelaria o "aberta" de uma tarefa que alguém já concluiu.
//
// O servidor não precisa saber dele: `validarNota` aceita qualquer nó que não
// seja imagem. O que o parser deixa entrar é o que tem id em formato de uuid.
import { Node, ReactNodeViewRenderer, mergeAttributes } from '@tiptap/react';
import { ehUuid } from '../../lib/notaImagens';
import { rotuloDoChip } from '../../lib/tarefaDeNota';
import { TarefaChipView } from './TarefaChipView';

export const NOME_CHIP = 'tarefaChip';

export const TarefaChip = Node.create({
  name: NOME_CHIP,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      tarefaId: {
        default: null,
        parseHTML: el => el.getAttribute('data-tarefa-id'),
        renderHTML: attrs => (attrs.tarefaId ? { 'data-tarefa-id': attrs.tarefaId as string } : {}),
      },
      dono: {
        default: '',
        parseHTML: el => el.getAttribute('data-dono') ?? '',
        renderHTML: attrs => (attrs.dono ? { 'data-dono': attrs.dono as string } : {}),
      },
    };
  },

  parseHTML() {
    return [{
      tag: 'span[data-tarefa-chip]',
      getAttrs: el => (ehUuid((el as HTMLElement).getAttribute('data-tarefa-id')) ? null : false),
    }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes({ 'data-tarefa-chip': '' }, HTMLAttributes), rotuloDoChip(String(node.attrs.dono ?? ''))];
  },

  renderText({ node }) {
    return `[${rotuloDoChip(String(node.attrs.dono ?? ''))}]`;
  },

  addNodeView() {
    return ReactNodeViewRenderer(TarefaChipView, { as: 'span', className: 'nota-tarefa-chip-no' });
  },
});
