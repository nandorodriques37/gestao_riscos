import type { Quadrant } from '../../types';
import { formatarNota, plural } from '../../lib/portfolioLabels';
import { ordenarLinhas, type LinhaIniciativa } from './iniciativasUi';

/** Limite alto/baixo nos dois eixos: 2,5 ou mais é alto. */
export const LIMITE_QUADRANTE = 2.5;

/** O nome é o VEREDITO da matriz ("não compensa"), não a próxima ação. */
export const NOME_QUADRANTE: Record<Quadrant, string> = {
  qw: 'Ganho rápido',
  ga: 'Grandes apostas',
  bp: 'Baixa prioridade',
  rv: 'Não compensa',
};

function quadranteDe(esforco: number, impacto: number): Quadrant {
  if (impacto >= LIMITE_QUADRANTE) return esforco < LIMITE_QUADRANTE ? 'qw' : 'ga';
  return esforco < LIMITE_QUADRANTE ? 'bp' : 'rv';
}

/** Uma iniciativa com nota, no lugar dela na fila. */
export interface ItemDaFila {
  linha: LinhaIniciativa;
  /** De 1 em diante. Filtrar um quadrante ou um ponto não a muda. */
  posicao: number;
  esforco: number;
  impacto: number;
  gravidade: number;
  nota: number;
  quadrante: Quadrant;
  /** O ponto do gráfico: quem tem o mesmo esforço e impacto divide o ponto. */
  ponto: string;
}

/**
 * A fila de prioridade: a mesma ordem da Lista, só com quem tem nota. A
 * cancelada fica fora, porque priorizar o que já foi descartado só rouba linha;
 * se a concluída entra, quem decide é o filtro da tela.
 */
export function filaDePrioridade(linhas: LinhaIniciativa[]): ItemDaFila[] {
  return ordenarLinhas(linhas.filter(l => l.nota != null && l.iniciativa.status !== 'cancelada'), 'prioridade')
    .map((linha, n) => {
      const esforco = linha.iniciativa.esforco!;
      const impacto = linha.iniciativa.impacto2!;
      return {
        linha, posicao: n + 1, esforco, impacto, gravidade: linha.iniciativa.gravidade!, nota: linha.nota!,
        quadrante: quadranteDe(esforco, impacto), ponto: `${esforco}|${impacto}`,
      };
    });
}

export const nomeDoItem = (x: ItemDaFila) => x.linha.iniciativa.nome || 'Iniciativa sem nome';

/** Onde a nota cai no eixo, em %: de 1 a 5, com meia casa de folga em cada ponta. */
export const lugarNoEixo = (valor: number) => ((valor - 0.5) / 5) * 100;

export interface PontoDaMatriz {
  /** O `ponto` dos itens dele. */
  chave: string;
  /** Do mais bem colocado ao último. */
  itens: ItemDaFila[];
  xPct: number;
  yPct: number;
  /** Diâmetro em px. É a ÁREA que cresce com a contagem. */
  tamanho: number;
  quadrante: Quadrant;
  descricao: string;
}

/**
 * Dispersão real: cada (esforço, impacto) é UM ponto, e quem o divide vira
 * contagem. Espalhar os empatados em volta mentiria sobre a posição, que é
 * justamente o que o eixo diz.
 */
export function pontosDaMatriz(fila: ItemDaFila[]): PontoDaMatriz[] {
  const porPonto = new Map<string, ItemDaFila[]>();
  for (const x of fila) porPonto.set(x.ponto, [...(porPonto.get(x.ponto) ?? []), x]);
  return [...porPonto].map(([chave, itens]) => {
    const { esforco, impacto, quadrante, nota } = itens[0];
    return {
      chave, itens, quadrante,
      xPct: lugarNoEixo(esforco),
      yPct: 100 - lugarNoEixo(impacto),
      tamanho: Math.round(18 * Math.sqrt(itens.length)),
      descricao: itens.length === 1
        ? `${nomeDoItem(itens[0])}: prioridade ${formatarNota(nota)}`
        : `${itens.length} no mesmo ponto (esforço ${formatarNota(esforco)}, impacto ${formatarNota(impacto)}): ${itens.map(nomeDoItem).join('; ')}`,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Nomes ao lado dos pontos                                            */
/* ------------------------------------------------------------------ */

/** Linhas da fila antes de "Ver todas": a altura do gráfico ao lado. */
export const FILA_CURTA = 10;

/**
 * O menor gráfico que escreve nomes, em px (`iniciativas.css` os esconde abaixo
 * dele). O ponto é em px e a posição em %: o que cabe aqui cabe nos maiores,
 * onde só sobra espaço.
 */
export const GRAFICO = { largura: 430, altura: 505 };
/** Largura do nome, em % do gráfico; na altura cabem duas linhas. */
export const LARGURA_NOME_PCT = 20;
const ALTURA_NOME = 32;
/** O respiro entre o ponto e o nome, em px. */
export const VAO_NOME = 3;
/** O alto e a base são do nome dos quadrantes. */
const FAIXA_QUADRANTE = 28;

export interface NomeNoPonto {
  ponto: PontoDaMatriz;
  /** O centro do nome na horizontal. */
  xPct: number;
  acima: boolean;
}

interface Caixa { esq: number; dir: number; topo: number; base: number }

const sobrepoe = (a: Caixa, b: Caixa) => a.esq < b.dir && b.esq < a.dir && a.topo < b.base && b.topo < a.base;

function caixaDoPonto(p: PontoDaMatriz): Caixa {
  const x = (p.xPct / 100) * GRAFICO.largura;
  const y = (p.yPct / 100) * GRAFICO.altura;
  const raio = p.tamanho / 2;
  return { esq: x - raio, dir: x + raio, topo: y - raio, base: y + raio };
}

function caixaDoNome(n: NomeNoPonto): Caixa {
  const ponto = caixaDoPonto(n.ponto);
  const x = (n.xPct / 100) * GRAFICO.largura;
  const meia = (LARGURA_NOME_PCT / 200) * GRAFICO.largura;
  const topo = n.acima ? ponto.topo - VAO_NOME - ALTURA_NOME : ponto.base + VAO_NOME;
  return { esq: x - meia, dir: x + meia, topo, base: topo + ALTURA_NOME };
}

/** Os lugares do nome, do preferido ao último: embaixo, em cima e um pouco para o lado. */
const LUGARES = [[false, 0], [true, 0], [false, -4], [false, 4], [true, -4], [true, 4]] as const;

/**
 * Os nomes que cabem no gráfico. Sem filtro, os dos pontos de quem abre a fila
 * ao lado; com filtro (`acesos`), os de todos que ficaram. O nome nunca cobre
 * outro nome, outro ponto nem o nome dos quadrantes: sem lugar livre ele some, e
 * continua na fila e sob o mouse, onde aparece sempre.
 */
export function nomesQueCabem(pontos: PontoDaMatriz[], sobre: string | null, acesos: ReadonlySet<string> | null): NomeNoPonto[] {
  const candidatos = pontos
    .filter(p => p.chave === sobre || (acesos ? acesos.has(p.chave) : p.itens[0].posicao <= FILA_CURTA))
    .sort((a, b) => Number(b.chave === sobre) - Number(a.chave === sobre) || a.itens[0].posicao - b.itens[0].posicao);
  const colocados: NomeNoPonto[] = [];
  const meia = LARGURA_NOME_PCT / 2;
  for (const ponto of candidatos) {
    const ocupado = [...pontos.filter(p => p !== ponto).map(caixaDoPonto), ...colocados.map(caixaDoNome)];
    const lugares = LUGARES.map(([acima, desvio]) => (
      { ponto, acima, xPct: Math.min(Math.max(ponto.xPct + desvio, meia), 100 - meia) }
    ));
    const livre = lugares.find(l => {
      const caixa = caixaDoNome(l);
      return caixa.topo >= FAIXA_QUADRANTE && caixa.base <= GRAFICO.altura - FAIXA_QUADRANTE
        && !ocupado.some(outra => sobrepoe(caixa, outra));
    });
    const lugar = livre ?? (ponto.chave === sobre ? lugares[0] : null);
    if (lugar) colocados.push(lugar);
  }
  return colocados;
}

/* ------------------------------------------------------------------ */
/* Cabeçalho                                                           */
/* ------------------------------------------------------------------ */

/** O título da Matriz: o que ela separou entre as abertas. */
export function tituloDaMatriz(abertas: ItemDaFila[]): string {
  if (abertas.length === 0) return 'Nenhuma iniciativa aberta foi avaliada';
  const rapidas = abertas.filter(x => x.quadrante === 'qw').length;
  if (rapidas === 0) return 'Nenhuma iniciativa aberta é ganho rápido';
  return rapidas === 1
    ? '1 iniciativa aberta rende mais com menos esforço'
    : `${rapidas} iniciativas abertas rendem mais com menos esforço`;
}

export function subtituloDaMatriz(avaliadas: number, abertas: number): string {
  if (avaliadas === 0) return 'A nota sai de três campos da iniciativa: esforço, impacto e gravidade.';
  const quantas = avaliadas === abertas
    ? plural(avaliadas, 'aberta e avaliada', 'abertas e avaliadas')
    : `${avaliadas} de ${abertas} abertas avaliadas`;
  return `${quantas}. Quanto maior a nota, antes ela vem.`;
}
