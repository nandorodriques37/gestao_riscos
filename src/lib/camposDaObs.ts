/**
 * Conversão das Observações em campos (Fase 3, Lote E).
 *
 * Boa parte das tarefas criadas fora do app chegou com a observação num
 * formato fixo, separado por ponto e vírgula:
 *
 *   "Urgência: Alta; Quem aguarda: V360, Graziela; Origem: Grupo Alta 16/12; resto"
 *
 * Daqui saem SÓ "Quem aguarda" e "Origem", e só quando o rótulo aparece
 * escrito. Texto sem rótulo não vira campo: adivinhar quem espera a partir de
 * prosa erraria calado. As Observações não mudam — o campo é cópia, não
 * mudança de lugar.
 *
 * Função pura, lida pela tela (a prévia) e pelo servidor (a gravação): o que
 * se grava é o que a prévia mostrou, recalculado sobre a observação que o
 * banco tem, com a versão conferida.
 */
export interface CamposDaObs {
  quem_aguarda: string;
  origem: string;
}

const ROTULOS: { campo: keyof CamposDaObs; re: RegExp }[] = [
  { campo: 'quem_aguarda', re: /^quem\s+aguarda\s*:\s*(.+)$/i },
  { campo: 'origem', re: /^origem\s*:\s*(.+)$/i },
];

/** O que a observação diz com rótulo. Campo sem rótulo volta vazio. */
export function camposDaObs(obs: string | null | undefined): CamposDaObs {
  const saida: CamposDaObs = { quem_aguarda: '', origem: '' };
  for (const pedaco of String(obs ?? '').split(/[;\n]/)) {
    const limpo = pedaco.trim();
    for (const { campo, re } of ROTULOS) {
      const m = limpo.match(re);
      if (m && !saida[campo]) saida[campo] = m[1].trim().replace(/[.,]+$/, '');
    }
  }
  return saida;
}

interface TarefaComObs {
  id: string;
  version: number;
  obs: string;
  quem_aguarda?: string;
  origem?: string;
}

/**
 * O que a conversão preencheria nesta tarefa: só campo VAZIO, e só se a
 * observação diz algo com rótulo. Nulo = nada a fazer. Campo já preenchido
 * (por alguém, à mão) nunca é sobrescrito.
 */
export function conversaoDaTarefa(t: TarefaComObs): Partial<CamposDaObs> | null {
  const achado = camposDaObs(t.obs);
  const patch: Partial<CamposDaObs> = {};
  if (achado.quem_aguarda && !(t.quem_aguarda ?? '').trim()) patch.quem_aguarda = achado.quem_aguarda;
  if (achado.origem && !(t.origem ?? '').trim()) patch.origem = achado.origem;
  return Object.keys(patch).length > 0 ? patch : null;
}

export interface LinhaDaPrevia<T> {
  tarefa: T;
  patch: Partial<CamposDaObs>;
}

/** A prévia: uma linha por tarefa que a conversão mexeria. */
export function previaDaConversao<T extends TarefaComObs>(tarefas: readonly T[]): LinhaDaPrevia<T>[] {
  const saida: LinhaDaPrevia<T>[] = [];
  for (const t of tarefas) {
    const patch = conversaoDaTarefa(t);
    if (patch) saida.push({ tarefa: t, patch });
  }
  return saida;
}
