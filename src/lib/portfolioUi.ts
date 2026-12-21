// Constantes e mapas que só a interface do portfólio usa. Ficam fora de
// `portfolioMetrics.ts` de propósito: aquele arquivo é de funções puras de
// domínio, e não deve conhecer nome de balde de migração nem cor de badge.
import type { BadgeKind, TierKind } from './calculations';
import type { ChaveLacuna, EstadoAmeaca, EstadoTratamento } from './portfolioMetrics';
import type { Tab } from '../types';

/**
 * Nome do objetivo temporário criado pela migração para acolher as iniciativas
 * promovidas. Precisa bater com `OBJETIVO_A_CLASSIFICAR` em
 * `api/_promocaoTriagem.ts` — o front não importa do `api/`, então o valor
 * aparece nos dois lados e é comparado por descrição.
 *
 * A tela o trata como balde, não como objetivo real: ele aparece tracejado e
 * fica fora da conta de "objetivo sem iniciativa". A métrica pura continua
 * contando-o, porque para ela ele é um objetivo como outro qualquer — corrigir
 * isso lá dentro seria enfiar uma string mágica numa função de domínio.
 */
export const OBJETIVO_BALDE = 'A CLASSIFICAR';

export const ROTULO_TRATAMENTO: Record<EstadoTratamento, string> = {
  sem_tratamento: 'Sem tratamento',
  aceito: 'Aceito',
  em_tratamento: 'Em tratamento',
  tratamento_concluido: 'Tratamento entregue',
};

/**
 * Cor do estado de tratamento. Ordinal de propósito — "sem tratamento" é pior
 * que "em tratamento" —, e sempre acompanhada do rótulo.
 */
export const BADGE_TRATAMENTO: Record<EstadoTratamento, BadgeKind> = {
  sem_tratamento: 'risco',
  aceito: 'neutro',
  em_tratamento: 'atencao',
  tratamento_concluido: 'ok',
};

/** Explica de onde o estado saiu — é derivado, e derivação não explicada vira desconfiança. */
export const AJUDA_TRATAMENTO: Record<EstadoTratamento, string> = {
  sem_tratamento: 'Nenhuma ação viva vinculada a este risco.',
  aceito: 'A resposta escolhida foi aceitar — não se cobra ação.',
  em_tratamento: 'Há ação em aberto, ou iniciativa vinculada que ainda não concluiu.',
  tratamento_concluido: 'Toda ação viva concluiu — e, quando está dentro de uma iniciativa, a iniciativa também.',
};

/**
 * Estado da ameaça a um objetivo (`ameacasDoObjetivo`). Rótulo, papel de
 * etiqueta e série da barra de composição saem daqui, juntos: a série
 * reaproveita as do tratamento de propósito — neutralizado é o verde de
 * `mitigado`, e só o mitigado confirmado chega a esse estado.
 */
export const ROTULO_AMEACA: Record<EstadoAmeaca, string> = {
  neutralizado: 'Neutralizado',
  em_tratamento: 'Em tratamento',
  sem_tratamento: 'Sem tratamento',
  aceito: 'Aceito',
};

export const BADGE_AMEACA: Record<EstadoAmeaca, BadgeKind> = {
  neutralizado: 'ok',
  em_tratamento: 'atencao',
  sem_tratamento: 'risco',
  aceito: 'neutro',
};

export const SERIE_AMEACA: Record<EstadoAmeaca, string> = {
  neutralizado: 'mitigado',
  em_tratamento: 'em_tratamento',
  sem_tratamento: 'sem_tratamento',
  aceito: 'aceito',
};

/* ------------------------------------------------------------------ */
/* Lacunas da cadeia                                                   */
/* ------------------------------------------------------------------ */

/**
 * Rótulo, explicação e destino de cada elo rompido da cadeia
 * objetivo → iniciativa → risco → trabalho.
 *
 * Fica aqui, e não em `portfolioMetrics.ts`, pelo mesmo motivo que
 * `ROTULO_TRATAMENTO`: aquele arquivo é de domínio puro e não deve conhecer
 * nome de aba nem texto de tela.
 */
export interface RotuloLacuna {
  /** O que está faltando, em uma linha. */
  titulo: string;
  /** Por que isso importa. Lacuna sem consequência vira ruído. */
  ajuda: string;
  /** Aba que resolve. */
  destino: Tab;
  /**
   * O gesto que fecha o elo, como sujeito da frase do "Comece por aqui":
   * "{resolver} fecha 40% do total." O texto do BOTÃO não mora aqui — é
   * `rotuloAbrir`, que diz quantos itens o recorte traz.
   */
  resolver: string;
  /** Camada da cadeia, para agrupar a lista na ordem da jornada. */
  camada: 'objetivo' | 'iniciativa' | 'risco' | 'trabalho';
  /**
   * O QUE os ids da lacuna são. Não é o mesmo que `camada`: o elo rompido
   * "iniciativa sem objetivo" pertence à camada do objetivo, mas os ids são de
   * iniciativa. Sem esta distinção, clicar num exemplo abriria a coisa errada.
   */
  entidade: 'objetivo' | 'iniciativa' | 'risco' | 'trabalho';
}

/** O nome escrito de cada camada — a cor da camada nunca aparece sem ele. */
export const ROTULO_CAMADA: Record<RotuloLacuna['camada'], string> = {
  objetivo: 'Objetivo',
  iniciativa: 'Iniciativa',
  risco: 'Risco',
  trabalho: 'Trabalho',
};

export const LACUNAS: Record<ChaveLacuna, RotuloLacuna> = {
  objetivo_sem_iniciativa: {
    titulo: 'Objetivo ativo sem iniciativa ativa',
    ajuda: 'Ninguém está trabalhando neles. É intenção, não plano.',
    destino: 'objetivos', resolver: 'Criar uma iniciativa para cada objetivo', camada: 'objetivo', entidade: 'objetivo',
  },
  iniciativa_sem_objetivo: {
    titulo: 'Iniciativa sem objetivo',
    ajuda: 'Não deveriam existir — a regra recusa na gravação. Provavelmente o objetivo delas foi excluído.',
    destino: 'iniciativas', resolver: 'Escolher o objetivo de cada iniciativa', camada: 'objetivo', entidade: 'iniciativa',
  },
  iniciativa_sem_marco: {
    titulo: 'Iniciativa ativa sem marco',
    ajuda: 'Sem entregável verificável, não há como saber se anda nem medir atraso.',
    destino: 'iniciativas', resolver: 'Definir o primeiro marco de cada iniciativa', camada: 'iniciativa', entidade: 'iniciativa',
  },
  iniciativa_parada: {
    titulo: 'Iniciativa parada',
    ajuda: 'Em execução, sem marco movimentado há mais de 30 dias. Ninguém cancela — só para de mexer.',
    destino: 'iniciativas', resolver: 'Movimentar um marco de cada iniciativa', camada: 'iniciativa', entidade: 'iniciativa',
  },
  risco_sem_tratamento: {
    titulo: 'Risco aberto sem tratamento',
    ajuda: 'Nenhuma ação viva vinculada, e a resposta não foi aceitar.',
    destino: 'registro', resolver: 'Criar o plano de ação deles', camada: 'risco', entidade: 'risco',
  },
  risco_sem_objetivo: {
    titulo: 'Risco que não sustenta objetivo nenhum',
    ajuda: 'É tratado, mas por mitigação autônoma — não dá para dizer que resultado de negócio ele protege. '
      + 'Promover a mitigação a iniciativa, ou vinculá-la a uma, fecha o elo.',
    destino: 'registro', resolver: 'Ligar a mitigação deles a uma iniciativa', camada: 'risco', entidade: 'risco',
  },
  trabalho_sem_dono: {
    titulo: 'Tarefa ou ação aberta sem dono',
    ajuda: 'Ninguém responde por ela. Prazo sem dono não cobra nada.',
    destino: 'tarefas', resolver: 'Atribuir donos', camada: 'trabalho', entidade: 'trabalho',
  },
  trabalho_atrasado: {
    titulo: 'Tarefa ou ação atrasada',
    ajuda: 'Prazo vencido e trabalho ainda aberto. Rotina não entra — controle contínuo nunca atrasa.',
    destino: 'tarefas', resolver: 'Concluir ou reprogramar as atrasadas', camada: 'trabalho', entidade: 'trabalho',
  },
};

const NOME_ENTIDADE: Record<RotuloLacuna['entidade'], { artigo: 'o' | 'a'; um: string }> = {
  objetivo: { artigo: 'o', um: 'objetivo' },
  iniciativa: { artigo: 'a', um: 'iniciativa' },
  risco: { artigo: 'o', um: 'risco' },
  trabalho: { artigo: 'a', um: 'tarefa' },
};

/**
 * O botão de cada elo solto: "Abrir os 12", "Abrir as 9", "Abrir o risco".
 *
 * UMA família de verbo — "Abrir …" navega e aplica o recorte. "Declarar …" é
 * para quando o sistema já provou o fato e falta a pessoa assumi-lo, e lacuna
 * é justamente o que ninguém provou. O rótulo leva a contagem, e não o nome de
 * uma tela: "Abrir o rastro" abria a Tabela, porque é nela que o recorte existe.
 */
export function rotuloAbrir(chave: ChaveLacuna, n: number): string {
  const { artigo, um } = NOME_ENTIDADE[LACUNAS[chave].entidade];
  return n === 1 ? `Abrir ${artigo} ${um}` : `Abrir ${artigo}s ${n}`;
}

/** O que a faixa do recorte escreve: o nome do elo e quantos itens ele traz. */
export function rotuloDoRecorte(recorte: string, n: number): string {
  const lacuna = LACUNAS[recorte as ChaveLacuna] as RotuloLacuna | undefined;
  return `${lacuna?.titulo ?? 'Itens que precisam de atenção'}: ${n}`;
}

/**
 * O julgamento de um KPI, escrito e em cor: a etiqueta diz a palavra, o acento
 * da barra repete o recado. Fica aqui para o Painel, Objetivos e Iniciativas
 * julgarem com a mesma régua — cada um com a sua cópia, "atenção" viraria três
 * cores diferentes.
 */
export function julgar(
  kind: BadgeKind,
  rotulo: string,
): { acento: 'brand' | TierKind; status: { rotulo: string; kind: BadgeKind } } {
  return {
    acento: kind === 'ok' ? 'baixo' : kind === 'atencao' ? 'medio' : kind === 'risco' ? 'critico' : 'brand',
    status: { rotulo, kind },
  };
}
