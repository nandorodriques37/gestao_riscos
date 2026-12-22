// Textos do Plano: o que `planoKr.ts` devolve como chave vira palavra aqui.
// Rótulo, etiqueta e frase moram num lugar só para a árvore, a revisão e o
// título dizerem a mesma coisa.
import type { BadgeKind } from './calculations';
import type { ConfiancaKr, FaltaNoKr, MotivoPino, PinoRevisao, TipoPino } from './planoKr';
import { DIAS_LEITURA_VENCIDA, PONTOS_ATENCAO } from './planoKr';
import { plural } from './portfolioLabels';

export const ROTULO_CONFIANCA: Record<ConfiancaKr, string> = {
  ritmo: 'No ritmo',
  atencao: 'Atenção',
  risco: 'Em risco',
  sem_leitura: 'Sem leitura',
  vaga: 'Meta vaga',
};

/** Só três estados têm croma; sem leitura e meta vaga são ausência, não juízo. */
export const BADGE_CONFIANCA: Record<ConfiancaKr, BadgeKind> = {
  ritmo: 'ok',
  atencao: 'atencao',
  risco: 'risco',
  sem_leitura: 'neutro',
  vaga: 'neutro',
};

export const ROTULO_FALTA: Record<FaltaNoKr, string> = {
  titulo: 'o que mede',
  partida: 'ponto de partida',
  meta: 'meta',
  caminho: 'meta diferente da partida',
  prazo: 'prazo',
};

/** "ponto de partida e meta", "meta, prazo e o que mede". */
export function listarFaltas(faltam: readonly FaltaNoKr[]): string {
  const t = faltam.map(f => ROTULO_FALTA[f]);
  if (t.length <= 1) return t.join('');
  return `${t.slice(0, -1).join(', ')} e ${t[t.length - 1]}`;
}

export interface TextoPino {
  rotulo: string;
  /** O que a regra cobra, numa linha. */
  regra: string;
  /** O verbo de quem resolve. */
  acao: string;
}

export const PINOS: Record<TipoPino, TextoPino> = {
  meta_vaga: {
    rotulo: 'Meta vaga',
    regra: 'Objetivo sem KR, ou KR sem ponto de partida, meta ou prazo.',
    acao: 'Completar KR',
  },
  lacuna: {
    rotulo: 'Lacuna',
    regra: 'KR ou objetivo sem nenhuma iniciativa aberta que o mova.',
    acao: 'Vincular iniciativa',
  },
  vinculo_fraco: {
    rotulo: 'Vínculo fraco',
    regra: 'Iniciativa aberta que não move KR nenhum, ou aponta para o KR de outro objetivo.',
    acao: 'Escolher o KR',
  },
  leitura: {
    rotulo: 'Leitura',
    regra: `KR sem leitura, ou com a última há mais de ${DIAS_LEITURA_VENCIDA} dias.`,
    acao: 'Registrar leitura',
  },
  datas: {
    rotulo: 'Datas',
    regra: 'Fim vencido, fim antes do início, ou aprovada que não começou.',
    acao: 'Replanejar',
  },
  dono: {
    rotulo: 'Dono',
    regra: 'Objetivo sem responsável.',
    acao: 'Definir dono',
  },
};

/**
 * O verbo do botão. Segue o tipo, salvo onde o motivo pede outro: objetivo sem
 * KR não tem o que completar, e objetivo sem iniciativa não tem KR a vincular.
 */
export function acaoDoPino(p: Pick<PinoRevisao, 'tipo' | 'motivo'>): string {
  if (p.motivo === 'sem_kr') return 'Definir KR';
  if (p.motivo === 'objetivo_sem_iniciativa') return 'Criar iniciativa';
  return PINOS[p.tipo].acao;
}

/** O motivo do pino, curto, para ir ao lado do nome do registro. */
export function textoDoMotivo(p: Pick<PinoRevisao, 'motivo' | 'faltam' | 'dias'>): string {
  const textos: Record<MotivoPino, string> = {
    sem_kr: 'sem KR',
    kr_incompleto: `falta ${listarFaltas(p.faltam ?? [])}`,
    kr_sem_iniciativa: 'nenhuma iniciativa move este KR',
    objetivo_sem_iniciativa: 'nenhuma iniciativa aberta',
    nao_move_kr: 'não move nenhum KR',
    kr_de_outro_objetivo: 'aponta para o KR de outro objetivo',
    sem_leitura: 'nenhuma leitura registrada',
    leitura_vencida: `última leitura há ${p.dias ?? DIAS_LEITURA_VENCIDA} dias`,
    fim_vencido: p.dias === 1 ? 'fim venceu ontem' : `fim venceu há ${p.dias ?? 0} dias`,
    fim_antes_do_inicio: 'fim antes do início',
    aprovada_sem_comecar: 'aprovada e não começou',
    sem_dono: 'sem responsável',
  };
  return textos[p.motivo];
}

/** Como a confiança se calcula — a legenda da faixa e do detalhe. */
export const REGRA_CONFIANCA =
  'Calculada pelo ritmo, nunca declarada: o traço na barra é onde o número deveria estar hoje, '
  + 'numa linha reta do ponto de partida à meta, no prazo. No ritmo: andou o esperado ou mais. '
  + `Atenção: até ${PONTOS_ATENCAO} pontos atrás. Em risco: mais que isso.`;

/**
 * O título da tela, afirmando o achado. Sai das mesmas contagens da faixa de
 * confiança: o título e a faixa nunca contam a mesma coisa por duas contas.
 */
export function tituloDoPlano(
  n: Record<ConfiancaKr, number>, objetivosAtivos: number,
): string | null {
  if (objetivosAtivos === 0) return null;
  const total = n.ritmo + n.atencao + n.risco + n.sem_leitura + n.vaga;
  if (total === 0) {
    return objetivosAtivos === 1
      ? '1 objetivo ativo e nenhum KR definido'
      : `${objetivosAtivos} objetivos ativos e nenhum KR definido`;
  }
  const deKrs = `de ${total} ${total === 1 ? 'KR' : 'KRs'}`;
  const semNumero = n.sem_leitura + n.vaga;
  if (n.risco > 0) {
    return `${n.risco} ${deKrs} fora do ritmo`
      + (semNumero > 0 ? `; ${semNumero} ainda sem número` : '');
  }
  if (n.atencao > 0) return `${n.atencao} ${deKrs} ${n.atencao === 1 ? 'pede' : 'pedem'} atenção`;
  if (semNumero > 0) return `${semNumero} ${deKrs} ainda sem número`;
  return total === 1 ? 'O KR está no ritmo' : `Os ${total} KRs estão no ritmo`;
}

/** O que cada tipo de pino É, para contar dentro de uma frase. */
const NOME_DO_PINO: Record<TipoPino, readonly [um: string, varios: string]> = {
  meta_vaga: ['meta vaga', 'metas vagas'],
  lacuna: ['lacuna', 'lacunas'],
  vinculo_fraco: ['vínculo fraco', 'vínculos fracos'],
  leitura: ['leitura a fazer', 'leituras a fazer'],
  datas: ['data a rever', 'datas a rever'],
  dono: ['objetivo sem dono', 'objetivos sem dono'],
};

/** "4 metas vagas", "1 vínculo fraco". */
export function contarPinos(tipo: TipoPino, n: number): string {
  return plural(n, ...NOME_DO_PINO[tipo]);
}

/**
 * O título da vista Revisão: quantos pontos a regra achou e por qual tipo a
 * pauta abre. Em três partes porque a do meio vai em alarme. Conta a mesma
 * lista que a tela mostra, na mesma ordem.
 */
export function tituloDaRevisao(
  pinos: readonly Pick<PinoRevisao, 'tipo'>[],
): { antes: string; alarme: string; depois: string } {
  const primeiro = pinos[0]?.tipo;
  if (!primeiro) return { antes: 'A revisão não achou nada a corrigir no plano', alarme: '', depois: '' };
  const n = pinos.filter(p => p.tipo === primeiro).length;
  const [um, varios] = NOME_DO_PINO[primeiro];
  return {
    antes: 'A revisão achou ',
    alarme: plural(pinos.length, 'ponto', 'pontos'),
    depois: ` no plano${n === pinos.length
      ? `: ${contarPinos(primeiro, n)}`
      : `; ${n === 1 ? `1 é ${um}` : `${n} são ${varios}`}`}`,
  };
}
