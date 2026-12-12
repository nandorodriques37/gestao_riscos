// Item de uma página que vira tarefa: qual bloco pode, que texto ele leva e
// onde o chip entra. É só leitura do documento — quem escreve é o
// `inserirChip`, numa transação só, que o Ctrl+Z desfaz.
//
// O texto do item NÃO é riscado nem apagado: o chip entra no fim da primeira
// linha, e a anotação continua sendo a anotação.
import type { Node as NoPM } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';
import { blocoEm, type Bloco } from './moverBloco';
import { NOME_CHIP } from './tarefaChip';

/** Os blocos que viram tarefa: o item de lista (comum ou de tarefa) e o parágrafo solto. */
const ELEGIVEIS = new Set(['paragraph', 'listItem', 'taskItem']);

export interface AlvoDaTarefa {
  /** A posição do bloco no documento (a que `blocoEm` entende). */
  pos: number;
  /** O texto da primeira linha, sem o chip. */
  texto: string;
  /** Onde o chip entra: o fim do conteúdo da primeira linha. */
  posChip: number;
}

/** O parágrafo cuja primeira linha é o texto do bloco, e onde o conteúdo dele começa. */
function paragrafoDe(bloco: Bloco): { no: NoPM; inicio: number } | null {
  if (!ELEGIVEIS.has(bloco.no.type.name)) return null;
  if (bloco.no.type.name === 'paragraph') return { no: bloco.no, inicio: bloco.pos + 1 };
  const primeiro = bloco.no.firstChild;
  return primeiro?.type.name === 'paragraph' ? { no: primeiro, inicio: bloco.pos + 2 } : null;
}

function textoSemChip(paragrafo: NoPM): { texto: string; temChip: boolean } {
  let texto = '';
  let temChip = false;
  paragrafo.forEach(filho => {
    if (filho.type.name === NOME_CHIP) temChip = true;
    else if (filho.isText) texto += filho.text ?? '';
  });
  return { texto: texto.replace(/\s+/g, ' ').trim(), temChip };
}

/**
 * O que dá para virar tarefa neste bloco, ou nulo: bloco de outro tipo, linha
 * em branco e item que já tem o chip (um item, uma tarefa).
 */
export function alvoDaTarefa(bloco: Bloco | null): AlvoDaTarefa | null {
  if (!bloco) return null;
  const par = paragrafoDe(bloco);
  if (!par) return null;
  const { texto, temChip } = textoSemChip(par.no);
  if (!texto || temChip) return null;
  return { pos: bloco.pos, texto, posChip: par.inicio + par.no.content.size };
}

/**
 * Reencontra o item depois de uma espera (a tarefa leva um round-trip ao
 * servidor e a pessoa continua digitando): primeiro onde estava; se o texto
 * dali mudou ou o item se mexeu, o primeiro item sem chip com o MESMO texto.
 */
export function acharAlvo(doc: NoPM, pos: number, texto: string): AlvoDaTarefa | null {
  const ali = alvoDaTarefa(blocoEm(doc, pos));
  if (ali && ali.texto === texto) return ali;
  let achado: AlvoDaTarefa | null = null;
  doc.descendants((no, p) => {
    if (achado) return false;
    if (!ELEGIVEIS.has(no.type.name)) return true;
    const alvo = alvoDaTarefa({ pos: p, no });
    if (alvo && alvo.texto === texto) achado = alvo;
    return !achado;
  });
  return achado;
}

export interface AtributosChip {
  tarefaId: string;
  dono: string;
}

/** Põe o chip no item. Falso quando o item sumiu ou já tem tarefa. Uma transação: Ctrl+Z desfaz. */
export function inserirChip(editor: Editor, pos: number, texto: string, attrs: AtributosChip): boolean {
  if (editor.isDestroyed) return false;
  const alvo = acharAlvo(editor.state.doc, pos, texto);
  if (!alvo) return false;
  return editor
    .chain()
    .insertContentAt(alvo.posChip, { type: NOME_CHIP, attrs })
    .run();
}
