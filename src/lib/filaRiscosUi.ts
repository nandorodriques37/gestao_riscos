// Textos da Fila de riscos: o que a linha escreve, o título e a frase da faixa
// "Comece por aqui". Funções puras sobre o que `filaDeDecisao` já calculou —
// nenhuma refaz régua, só dá nome.
import { computeScore, scoreTier } from './calculations';
import { nomeRisco, plural } from './portfolioLabels';
import {
  andamentoDoTratamento, grupoDaFila, GRUPOS_FILA,
  type EstadoTratamento, type FilaDeRiscos, type GrupoFila, type RiscoComTratamento,
} from './portfolioMetrics';
import type { EstadoDaTarefa } from '../components/common/EstadoTarefa';
import type { Iniciativa } from '../types';

/** O nome de cada grupo, o mesmo na Fila e na Análise. */
export const ROTULO_GRUPO: Record<GrupoFila, string> = {
  pronto_fechar: 'Pronto para fechar',
  sem_tratamento: 'Sem tratamento',
  em_tratamento: 'Em tratamento',
  mitigado: 'Mitigado',
  aceito: 'Aceito',
};

/** Como o grupo se afirma numa frase: [um risco, vários]. */
const FRASE_GRUPO: Record<GrupoFila, readonly [string, string]> = {
  pronto_fechar: ['está pronto para fechar', 'estão prontos para fechar'],
  sem_tratamento: ['está sem tratamento', 'estão sem tratamento'],
  em_tratamento: ['está em tratamento', 'estão em tratamento'],
  mitigado: ['foi mitigado', 'foram mitigados'],
  aceito: ['foi aceito', 'foram aceitos'],
};

/**
 * O achado da Análise: o maior grupo, com a base ("23 de 46 riscos estão
 * prontos para fechar"). Empate fica com o que vem antes na fila, que é o que
 * pede decisão primeiro.
 */
export function achadoDoTratamento(contagem: Record<GrupoFila, number>): string {
  const total = GRUPOS_FILA.reduce((soma, g) => soma + contagem[g], 0);
  if (total === 0) return 'Ainda não há risco para acompanhar o tratamento';
  const maior = GRUPOS_FILA.reduce((a, b) => (contagem[b] > contagem[a] ? b : a));
  const n = contagem[maior];
  return `${n} de ${plural(total, 'risco', 'riscos')} ${FRASE_GRUPO[maior][n === 1 ? 0 : 1]}`;
}

/** O estado do tratamento escrito: "ação concluída", "nenhuma ação", "1 de 3 ações". */
export function textoTratamento(t: RiscoComTratamento, iniciativas: Iniciativa[]): string {
  if (t.estado === 'aceito') return 'risco aceito';
  const { total, concluidas } = andamentoDoTratamento(t.acoes, iniciativas);
  if (total === 0) return 'nenhuma ação';
  if (concluidas === total) return total === 1 ? 'ação concluída' : 'ações concluídas';
  return `${concluidas} de ${total} ${total === 1 ? 'ação' : 'ações'}`;
}

const FORMA_TRATAMENTO: Record<EstadoTratamento, EstadoDaTarefa | null> = {
  sem_tratamento: 'atrasada',
  em_tratamento: 'em_andamento',
  tratamento_concluido: 'concluida',
  aceito: null,
};

/**
 * A forma que vai ao lado do texto: triângulo de alerta, meio círculo, check.
 * Sem forma quando não há andamento a mostrar — risco aceito, ou já declarado
 * mitigado sem ação nenhuma, que não é mais elo solto.
 */
export function formaDoTratamento(t: RiscoComTratamento): EstadoDaTarefa | null {
  if (t.estado === 'sem_tratamento' && grupoDaFila(t) !== 'sem_tratamento') return null;
  return FORMA_TRATAMENTO[t.estado];
}

/** Riscos críticos (P × I acima de 14) de um grupo — a régua da tabela e da Análise. */
export function criticosDoGrupo(grupo: RiscoComTratamento[]): RiscoComTratamento[] {
  return grupo.filter(t => scoreTier(computeScore(t.risco)) === 'critico');
}

/** O título afirma o achado; sem risco esperando fechamento, a reserva. */
export function tituloDaFila(prontos: number): string {
  if (prontos === 0) return 'Nenhum risco esperando fechamento';
  return prontos === 1
    ? '1 risco já foi tratado e ninguém o fechou'
    : `${prontos} riscos já foram tratados e ninguém os fechou`;
}

export interface DicaDaFila {
  /** `fechar` declara mitigados os `riscos`; `tratar` abre o plano do primeiro. */
  faz: 'fechar' | 'tratar';
  /** Os riscos de que a frase fala, do mais crítico para o menos. */
  riscos: RiscoComTratamento[];
  /** A frase em três partes; `alvo` é o que vai em destaque. */
  antes: string;
  alvo: string;
  depois: string;
  botao: string;
}

/** A área com mais riscos na lista, se alguma se repete. */
function areaMaisComum(lista: RiscoComTratamento[]): { area: string; n: number } | null {
  const areas = new Map<string, number>();
  for (const t of lista) {
    const a = t.risco.area.trim();
    if (a) areas.set(a, (areas.get(a) ?? 0) + 1);
  }
  const [area, n] = [...areas.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return n > 1 ? { area, n } : null;
}

/**
 * O que fazer primeiro na Fila: fechar os críticos prontos; sem críticos, todos
 * os prontos; sem prontos, o plano de ação do mais crítico descoberto. `null`
 * quando nada espera decisão. Os `riscos` são os mesmos de que a frase fala: é
 * sobre eles, e só eles, que o botão age.
 */
export function dicaDaFila(fila: FilaDeRiscos): DicaDaFila | null {
  const { pronto_fechar: prontos, sem_tratamento: sem } = fila.grupos;
  const criticos = criticosDoGrupo(prontos);
  const fechar = criticos.length > 0 ? criticos : prontos;
  if (fechar.length === 1) {
    return {
      faz: 'fechar', riscos: fechar, antes: 'feche ', alvo: nomeRisco(fechar[0].risco),
      depois: criticos.length > 0 ? ': é crítico e a ação terminou.' : ': a ação terminou e falta dizer se a ameaça caiu.',
      botao: 'Fechar o risco',
    };
  }
  if (fechar.length > 1) {
    const n = fechar.length;
    const comum = criticos.length > 0 ? areaMaisComum(fechar) : null;
    const terminou = 'com ação concluída';
    return {
      faz: 'fechar', riscos: fechar, antes: 'feche os ',
      alvo: criticos.length > 0 ? `${n} riscos críticos` : `${n} riscos`,
      depois: `${
        comum === null ? ` ${terminou}.`
          : comum.n === n ? ` de ${comum.area} ${terminou}.`
            : ` ${terminou}; ${comum.n} são de ${comum.area}.`
      } Você confere a lista antes.`,
      botao: `Fechar os ${n}`,
    };
  }

  const criticosSem = criticosDoGrupo(sem);
  const tratar = criticosSem.length > 0 ? criticosSem : sem;
  if (tratar.length === 0) return null;
  const critico = criticosSem.length > 0;
  return {
    faz: 'tratar', riscos: tratar, antes: 'crie o plano de ação de ', alvo: nomeRisco(tratar[0].risco),
    depois: tratar.length === 1
      ? (critico ? ': é crítico e não tem nenhuma ação.' : ': é o único sem tratamento.')
      : (critico ? `, o primeiro dos ${tratar.length} críticos sem nenhuma ação.` : `, o primeiro dos ${tratar.length} sem tratamento.`),
    botao: 'Criar plano de ação',
  };
}
