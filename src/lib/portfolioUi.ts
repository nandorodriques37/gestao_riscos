// Constantes e mapas que só a interface do portfólio usa. Ficam fora de
// `portfolioMetrics.ts` de propósito: aquele arquivo é de funções puras de
// domínio, e não deve conhecer nome de balde de migração nem cor de badge.
import type { BadgeKind, TierKind } from './calculations';
import type { CamadaCadeia, ChaveLacuna, EstadoAmeaca, EstadoTratamento } from './portfolioMetrics';
import type { Pessoa, Tab } from '../types';
import { plural } from './portfolioLabels';
import { RECORTE_SEM_KR, pessoaDoRecorte } from './recortes';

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
   * O gesto que fecha o elo, na voz do "Comece por aqui": começa com verbo e
   * leva a contagem em `alvo`, o trecho em negrito. O texto do BOTÃO não mora
   * aqui — é `rotuloAbrir`, que diz quantos itens o recorte traz.
   */
  comece: (n: number) => { antes: string; alvo: string; depois: string };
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

/** A camada como coluna da cadeia: o nome no plural e a aba que a mostra. */
export const COLUNA_CAMADA: Record<CamadaCadeia, { nome: string; destino: Tab }> = {
  objetivo: { nome: 'Objetivos', destino: 'objetivos' },
  iniciativa: { nome: 'Iniciativas', destino: 'iniciativas' },
  risco: { nome: 'Riscos', destino: 'registro' },
  trabalho: { nome: 'Tarefas e ações', destino: 'tarefas' },
};

export const LACUNAS: Record<ChaveLacuna, RotuloLacuna> = {
  objetivo_sem_iniciativa: {
    titulo: 'Objetivo ativo sem iniciativa ativa',
    ajuda: 'Ninguém está trabalhando neles. É intenção, não plano.',
    destino: 'objetivos', camada: 'objetivo', entidade: 'objetivo',
    comece: n => ({
      antes: 'crie iniciativa para ', alvo: plural(n, 'objetivo', 'objetivos'),
      depois: `; hoje ninguém trabalha ${n === 1 ? 'nele' : 'neles'}.`,
    }),
  },
  iniciativa_sem_objetivo: {
    titulo: 'Iniciativa sem objetivo',
    ajuda: 'Não deveriam existir — a regra recusa na gravação. Provavelmente o objetivo delas foi excluído.',
    destino: 'iniciativas', camada: 'objetivo', entidade: 'iniciativa',
    comece: n => ({
      antes: 'escolha o objetivo de ', alvo: plural(n, 'iniciativa', 'iniciativas'),
      depois: `; sem ele, não se sabe a que ${n === 1 ? 'ela serve' : 'elas servem'}.`,
    }),
  },
  iniciativa_sem_marco: {
    titulo: 'Iniciativa ativa sem marco',
    ajuda: 'Sem entregável verificável, não há como saber se anda nem medir atraso.',
    destino: 'iniciativas', camada: 'iniciativa', entidade: 'iniciativa',
    comece: n => ({
      antes: 'defina o primeiro marco de ', alvo: plural(n, 'iniciativa', 'iniciativas'),
      depois: '; sem ele, não há como medir atraso.',
    }),
  },
  iniciativa_parada: {
    titulo: 'Iniciativa parada',
    ajuda: 'Em execução, sem marco movimentado há mais de 30 dias. Ninguém cancela — só para de mexer.',
    destino: 'iniciativas', camada: 'iniciativa', entidade: 'iniciativa',
    comece: n => ({
      antes: 'movimente um marco de ', alvo: plural(n, 'iniciativa parada', 'iniciativas paradas'),
      depois: ' há mais de 30 dias.',
    }),
  },
  risco_sem_tratamento: {
    titulo: 'Risco aberto sem tratamento',
    ajuda: 'Nenhuma ação viva vinculada, e a resposta não foi aceitar.',
    destino: 'registro', camada: 'risco', entidade: 'risco',
    comece: n => ({
      antes: 'crie o plano de ação de ', alvo: plural(n, 'risco aberto', 'riscos abertos'),
      depois: `; hoje ${n === 1 ? 'ele não' : 'nenhum'} tem tratamento.`,
    }),
  },
  risco_sem_objetivo: {
    titulo: 'Risco que não sustenta objetivo nenhum',
    ajuda: 'É tratado, mas por mitigação autônoma — não dá para dizer que resultado de negócio ele protege. '
      + 'Promover a mitigação a iniciativa, ou vinculá-la a uma, fecha o elo.',
    destino: 'registro', camada: 'risco', entidade: 'risco',
    comece: n => ({
      antes: 'ligue a mitigação de ', alvo: plural(n, 'risco', 'riscos'),
      depois: ` a uma iniciativa; sem ela, não ${n === 1 ? 'sustenta' : 'sustentam'} objetivo nenhum.`,
    }),
  },
  trabalho_sem_dono: {
    titulo: 'Tarefa ou ação aberta sem dono',
    ajuda: 'Ninguém responde por ela. Prazo sem dono não cobra nada.',
    destino: 'tarefas', camada: 'trabalho', entidade: 'trabalho',
    comece: n => ({
      antes: 'dê um dono a ', alvo: plural(n, 'tarefa', 'tarefas'),
      depois: `; sem dono, ninguém responde por ${n === 1 ? 'ela' : 'elas'}.`,
    }),
  },
  trabalho_atrasado: {
    titulo: 'Tarefa ou ação atrasada',
    ajuda: 'Prazo vencido e trabalho ainda aberto. Rotina não entra — controle contínuo nunca atrasa.',
    destino: 'tarefas', camada: 'trabalho', entidade: 'trabalho',
    comece: n => ({
      antes: 'conclua ou reprograme ', alvo: plural(n, 'tarefa', 'tarefas'),
      depois: ' com o prazo vencido.',
    }),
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
 * uma tela: quem escolhe a tela é o recorte.
 */
export function rotuloAbrir(chave: ChaveLacuna, n: number): string {
  const { artigo, um } = NOME_ENTIDADE[LACUNAS[chave].entidade];
  return n === 1 ? `Abrir ${artigo} ${um}` : `Abrir ${artigo}s ${n}`;
}

/** O que a faixa do recorte escreve: o nome do elo e quantos itens ele traz. */
export function rotuloDoRecorte(recorte: string, n: number, pessoas: readonly Pessoa[] = []): string {
  const pessoa = pessoaDoRecorte(recorte);
  if (pessoa) {
    const nome = pessoas.find(p => p.id === pessoa.id)?.nome ?? 'quem não tem mais ficha';
    return `${pessoa.aba === 'iniciativas' ? 'Iniciativas ativas' : 'Tarefas abertas'} de ${nome}: ${n}`;
  }
  const lacuna = LACUNAS[recorte as ChaveLacuna] as RotuloLacuna | undefined;
  const nome = recorte === RECORTE_SEM_KR ? 'Iniciativa aberta que não move KR' : lacuna?.titulo;
  return `${nome ?? 'Itens que precisam de atenção'}: ${n}`;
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
