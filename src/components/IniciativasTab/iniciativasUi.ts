import type { Iniciativa, Kr, Marco, Objetivo, Pessoa } from '../../types';
import { computePrioriz, round2 } from '../../lib/calculations';
import { dataPlanoMarco, estadoDoMarco } from '../../lib/marcos';
import { chaveDoNome } from '../../lib/nomes';
import { fimDaIniciativa, iniciativaAberta, krQueMove } from '../../lib/planoKr';
import { ROTULO_FONTE, formatarData, plural } from '../../lib/portfolioLabels';
import { iniciativaAtiva } from '../../lib/portfolioMetrics';
import { OBJETIVO_BALDE } from '../../lib/portfolioUi';

/** Pendências com prazo primeiro, incluindo as vencidas; entregues e canceladas ficam fora. */
export function proximoMarco(marcos: Marco[], iniciativaId: string): Marco | undefined {
  return marcos.filter(m => m.iniciativa_id === iniciativaId && m.status !== 'entregue' && m.status !== 'cancelado')
    .sort((a, b) => (dataPlanoMarco(a) ?? '9999').localeCompare(dataPlanoMarco(b) ?? '9999') || a.nome.localeCompare(b.nome, 'pt-BR'))[0];
}

export type ComecePorAqui =
  | { kind: 'fim_vencido'; iniciativas: Iniciativa[] }
  | { kind: 'marco_vencido'; n: number; iniciativa: Iniciativa; marco: Marco; dias: number }
  | { kind: 'sem_marco'; n: number; iniciativa: Iniciativa }
  | { kind: 'sem_data'; n: number; iniciativa: Iniciativa; marco: Marco }
  | null;

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/**
 * O "Comece por aqui" da aba, em dados: o que fazer primeiro no portfólio.
 * Ordem: fim planejado vencido (todas de uma vez, no lote) → marco vencido (o
 * mais antigo) → ativa sem marco (a de maior prioridade) → marco sem data. Sem
 * nada disso não há o que recomendar, e a faixa não aparece. Função pura; quem
 * escreve o texto é o componente.
 */
export function comecePorAqui(e: {
  iniciativas: Iniciativa[]; vencidas: Iniciativa[]; marcos: Marco[];
  atrasadas: Iniciativa[]; semMarco: Iniciativa[]; hoje: string;
}): ComecePorAqui {
  if (e.vencidas.length > 0) return { kind: 'fim_vencido', iniciativas: e.vencidas };

  // A encerrada não pede data nem marco: a recomendação é sobre o que ainda anda.
  const abertas = e.iniciativas.filter(i => i.status !== 'concluida' && i.status !== 'cancelada');
  const porId = new Map(abertas.map(i => [i.id, i]));
  const pendentes = e.marcos.filter(m => m.status === 'previsto' && m.iniciativa_id && porId.has(m.iniciativa_id));

  const vencidos = pendentes
    .filter(m => estadoDoMarco(m, e.hoje) === 'atrasado' && e.atrasadas.some(a => a.id === m.iniciativa_id))
    .sort((a, b) => (dataPlanoMarco(a) ?? '').localeCompare(dataPlanoMarco(b) ?? ''));
  if (vencidos.length > 0) {
    const m = vencidos[0];
    return {
      kind: 'marco_vencido', n: e.atrasadas.length, iniciativa: porId.get(m.iniciativa_id!)!, marco: m,
      dias: Math.max(1, diasEntre(dataPlanoMarco(m)!, e.hoje)),
    };
  }

  if (e.semMarco.length > 0) {
    const melhor = [...e.semMarco].sort((a, b) => (computePrioriz(b) ?? -1) - (computePrioriz(a) ?? -1))[0];
    return { kind: 'sem_marco', n: e.semMarco.length, iniciativa: melhor };
  }

  const semData = pendentes.filter(m => dataPlanoMarco(m) == null);
  if (semData.length > 0) {
    return { kind: 'sem_data', n: semData.length, iniciativa: porId.get(semData[0].iniciativa_id!)!, marco: semData[0] };
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Lista                                                               */
/* ------------------------------------------------------------------ */

/** "18/12", e com o ano só quando não é o corrente: "04/01/27". */
export function dataCurta(iso: string, hoje: string): string {
  const data = formatarData(iso);
  return iso.slice(0, 4) === hoje.slice(0, 4) ? data.slice(0, 5) : data;
}

/** Tudo o que a linha mostra, já resolvido: a tela só desenha. */
export interface LinhaIniciativa {
  iniciativa: Iniciativa;
  aberta: boolean;
  /** Nulo sem objetivo ou no balde da migração, que é a mesma falta. */
  objetivo: string | null;
  /** O KR que ela move, com a posição dele no objetivo ("KR 2"). */
  kr: { n: number; titulo: string } | null;
  /** O próprio objetivo tem KR para escolher. */
  temKr: boolean;
  dono: string;
  /** O que a situação sozinha não diz: "parada há 93 dias", "início era 01/10". */
  apoio: string | null;
  /** Na ordem do plano, sem os cancelados. */
  marcos: Marco[];
  entregues: number;
  proximo: Marco | undefined;
  /** O marco que espera data. Só na aberta: a encerrada não deve mais nada. */
  semData: Marco | undefined;
  /** Ativa sem marco: não há como verificar a entrega. Backlog ainda pode. */
  semMarco: boolean;
  fim: string | null;
  /** Dias desde o fim planejado; 0 quando não venceu ou já encerrou. */
  atraso: number;
  nota: number | null;
}

function apoioDaSituacao(i: Iniciativa, parada: number | undefined, hoje: string): string | null {
  if (parada != null) return `parada há ${plural(parada, 'dia', 'dias')}`;
  if (i.status !== 'aprovada' || !i.inicio) return null;
  if (i.inicio === hoje) return 'começa hoje';
  return `${i.inicio < hoje ? 'início era' : 'começa'} ${dataCurta(i.inicio, hoje)}`;
}

export function linhasDasIniciativas(e: {
  iniciativas: Iniciativa[]; objetivos: Objetivo[]; krs: Kr[]; pessoas: Pessoa[]; marcos: Marco[];
  /** Dias sem mudança das que o Painel chama de paradas (`zumbis`). */
  diasParada: ReadonlyMap<string, number>;
  hoje: string;
}): LinhaIniciativa[] {
  const objetivos = new Map(e.objetivos.map(o => [o.id, o.descricao]));
  const pessoas = new Map(e.pessoas.map(p => [p.id, p.nome]));
  const krPorId = new Map(e.krs.map(k => [k.id, k]));

  return e.iniciativas.map(i => {
    const aberta = iniciativaAberta(i);
    const objetivo = i.objetivo_id ? objetivos.get(i.objetivo_id) : undefined;
    const doObjetivo = e.krs.filter(k => k.objetivo_id === i.objetivo_id);
    const kr = krQueMove(i, krPorId);
    const marcos = e.marcos
      .filter(m => m.iniciativa_id === i.id && m.status !== 'cancelado')
      .sort((a, b) => (dataPlanoMarco(a) ?? '9999').localeCompare(dataPlanoMarco(b) ?? '9999'));
    const fim = fimDaIniciativa(i);
    return {
      iniciativa: i,
      aberta,
      objetivo: objetivo && objetivo !== OBJETIVO_BALDE ? objetivo : null,
      kr: kr && { n: doObjetivo.indexOf(kr) + 1, titulo: kr.titulo },
      temKr: doObjetivo.length > 0,
      dono: i.dono_id ? pessoas.get(i.dono_id) ?? 'Responsável removido' : 'Sem responsável',
      apoio: apoioDaSituacao(i, e.diasParada.get(i.id), e.hoje),
      marcos,
      entregues: marcos.filter(m => m.status === 'entregue').length,
      proximo: proximoMarco(marcos, i.id),
      semData: aberta ? marcos.find(m => m.status === 'previsto' && !dataPlanoMarco(m)) : undefined,
      semMarco: iniciativaAtiva(i) && marcos.length === 0,
      fim,
      atraso: aberta && fim ? Math.max(0, diasEntre(fim, e.hoje)) : 0,
      nota: computePrioriz(i),
    };
  });
}

/** Da maior nota para a menor; no empate da nota que a tela mostra, quem custa menos. Sem nota, no fim. */
function compararPrioridade(a: LinhaIniciativa, b: LinhaIniciativa): number {
  if (a.nota == null || b.nota == null) return Number(a.nota == null) - Number(b.nota == null);
  return round2(b.nota) - round2(a.nota) || (a.iniciativa.esforco ?? 0) - (b.iniciativa.esforco ?? 0);
}

export type AgrupamentoIni = 'objetivo' | 'dono' | 'origem' | 'recurso';
export type OrdemIni = 'prioridade' | 'prazo' | 'nome';

export function ordenarLinhas(linhas: LinhaIniciativa[], ordem: OrdemIni): LinhaIniciativa[] {
  const porNome = (a: LinhaIniciativa, b: LinhaIniciativa) => a.iniciativa.nome.localeCompare(b.iniciativa.nome, 'pt-BR');
  const prazo = (l: LinhaIniciativa) => dataPlanoMarco(l.proximo) ?? '9999';
  return [...linhas].sort((a, b) => (
    (ordem === 'prazo' ? prazo(a).localeCompare(prazo(b)) : 0)
    || (ordem === 'nome' ? 0 : compararPrioridade(a, b))
    || porNome(a, b)
  ));
}

export interface GrupoDeLinhas {
  /** A identidade do grupo. O título é rótulo e repete: dois objetivos sem descrição têm o mesmo. */
  chave: string;
  titulo: string;
  /** Sem objetivo ou sem dono: elo partido, em alerta. */
  falta: boolean;
  linhas: LinhaIniciativa[];
  /** Soma do impacto em R$ de quem preencheu; nulo quando ninguém preencheu. */
  impacto: number | null;
  /** Média da prioridade das avaliadas; nulo quando nenhuma foi. */
  prioridadeMedia: number | null;
}

/** De que grupo a linha é: `vazio` quando lhe falta justamente o que agrupa. */
function grupoDaLinha(l: LinhaIniciativa, por: AgrupamentoIni): { chave: string; titulo: string; vazio: boolean } {
  const i = l.iniciativa;
  if (por === 'objetivo') return { chave: i.objetivo_id ?? '', titulo: l.objetivo ?? 'Sem objetivo vinculado', vazio: l.objetivo == null };
  if (por === 'dono') return { chave: i.dono_id ?? '', titulo: i.dono_id ? l.dono : 'Sem dono', vazio: !i.dono_id };
  if (por === 'recurso') return { chave: chaveDoNome(i.recurso), titulo: i.recurso.trim() || 'Sem recurso definido', vazio: !i.recurso.trim() };
  return { chave: i.fonte, titulo: ROTULO_FONTE[i.fonte], vazio: !i.fonte };
}

/** O grupo mais cheio primeiro; o de quem não tem o que agrupa, sempre no fim. */
export function agruparLinhas(linhas: LinhaIniciativa[], por: AgrupamentoIni, ordem: OrdemIni): GrupoDeLinhas[] {
  const grupos = new Map<string, { titulo: string; vazio: boolean; linhas: LinhaIniciativa[] }>();
  for (const l of linhas) {
    const { chave, titulo, vazio } = grupoDaLinha(l, por);
    const g = grupos.get(chave) ?? { titulo, vazio, linhas: [] };
    g.linhas.push(l);
    grupos.set(chave, g);
  }
  return [...grupos]
    .sort(([, a], [, b]) => Number(a.vazio) - Number(b.vazio) || b.linhas.length - a.linhas.length)
    .map(([chave, g]) => {
      const valores = g.linhas.map(l => l.iniciativa.impacto_rs).filter((v): v is number => v != null);
      const notas = g.linhas.map(l => l.nota).filter((v): v is number => v != null);
      return {
        chave,
        titulo: g.titulo,
        falta: g.vazio && (por === 'objetivo' || por === 'dono'),
        linhas: ordenarLinhas(g.linhas, ordem),
        impacto: valores.length > 0 ? valores.reduce((t, v) => t + v, 0) : null,
        prioridadeMedia: notas.length > 0 ? round2(notas.reduce((t, v) => t + v, 0) / notas.length) : null,
      };
    });
}

/** O subtítulo da Lista: o que está andando, o que devia ter começado e quanto já se entregou. */
export function subtituloDaLista(iniciativas: Iniciativa[], marcos: Marco[], hoje: string): string {
  const andando = iniciativas.filter(i => i.status === 'em_execucao').length;
  const naoComecaram = iniciativas.filter(i => i.status === 'aprovada' && i.inicio != null && i.inicio < hoje).length;
  const doPlano = marcos.filter(m => m.status !== 'cancelado');
  const partes = [`${andando || 'Nenhuma'} em execução`];
  if (naoComecaram > 0) partes.push(`${plural(naoComecaram, 'aprovada', 'aprovadas')} com o início vencido`);
  if (doPlano.length > 0) {
    partes.push(`${doPlano.filter(m => m.status === 'entregue').length} de ${plural(doPlano.length, 'marco entregue', 'marcos entregues')}`);
  }
  return `${partes.join(', ')}.`;
}
