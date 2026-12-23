// O que Riscos mostra de cada risco, numa passada só: a Fila, a Tabela e a
// Análise leem a mesma linha e o mesmo filtro. Nenhuma régua nova — estado,
// grupo, dono e nota saem das funções que o Painel já usa.
import type { AcaoRisco, Iniciativa, Objetivo, Pessoa, StoredRiskRecord } from '../types';
import type { EstadoDaTarefa } from '../components/common/EstadoTarefa';
import { computePrioriz, computeScore, scoreTier, type TierKind } from './calculations';
import { formaDoTratamento, textoTratamento } from './filaRiscosUi';
import { chaveDoNome } from './nomes';
import { nomeRisco, ROTULO_SITUACAO, ROTULO_STATUS_INICIATIVA } from './portfolioLabels';
import {
  donoDoRisco, grupoDaFila, GRUPOS_FILA, riscosMapeados, tratamentoDosRiscos, type GrupoFila,
} from './portfolioMetrics';
import { normalizarBusca } from './trechoBusca';

/** Para onde uma ação foi: a iniciativa que a carrega e o objetivo que ela sustenta. */
export interface Caminho {
  acao: AcaoRisco;
  iniciativa: Iniciativa | null;
  objetivo: Objetivo | null;
  dono: string | null;
}

export interface LinhaRisco {
  risco: StoredRiskRecord;
  nome: string;
  /** `null` = encerrado: obsoleto ou descartado, fora do radar. */
  grupo: GrupoFila | null;
  score: number | null;
  tier: TierKind;
  prioridade: number | null;
  dono: string | null;
  /** Só as ações vivas: a cancelada não trata nem sustenta nada. */
  caminhos: Caminho[];
  /** Os objetivos que o risco sustenta, sem repetir. */
  objetivos: Objetivo[];
  forma: EstadoDaTarefa | null;
  tratamento: string;
}

/** As situações em que a pessoa já decidiu: a linha escreve a decisão. */
const DECIDIDAS = ['mitigado', 'obsoleto', 'descartado'] as const;

export function linhasDeRisco(
  records: StoredRiskRecord[], acoes: AcaoRisco[], iniciativas: Iniciativa[],
  objetivos: Objetivo[], pessoas: Pessoa[],
): LinhaRisco[] {
  const nomePorId = new Map(pessoas.map(p => [p.id, p.nome]));
  // "KAUAN" do cadastro antigo e "Kauan" da ficha são a mesma pessoa.
  const fichaPorChave = new Map(pessoas.map(p => [chaveDoNome(p.nome), p.nome]));
  const iniciativaPorId = new Map(iniciativas.map(i => [i.id, i]));
  const objetivoPorId = new Map(objetivos.map(o => [o.id, o]));

  return tratamentoDosRiscos(riscosMapeados(records), acoes, iniciativas).map(t => {
    const risco = t.risco as StoredRiskRecord;
    const score = computeScore(risco);
    const grupo = grupoDaFila(t);
    const caminhos = t.acoes.filter(a => a.status !== 'cancelada').map((acao): Caminho => {
      const iniciativa = iniciativaPorId.get(acao.iniciativa_id ?? '') ?? null;
      return {
        acao,
        iniciativa,
        objetivo: objetivoPorId.get(iniciativa?.objetivo_id ?? '') ?? null,
        dono: nomePorId.get(acao.dono_id ?? '') ?? null,
      };
    });
    // Uma ação só, dentro de iniciativa que ainda anda: é por ela que se espera.
    const espera = grupo === 'em_tratamento' && caminhos.length === 1 ? caminhos[0].iniciativa : null;
    const decisao = DECIDIDAS.find(s => s === risco.situacao);
    const dono = donoDoRisco(risco, t.acoes, nomePorId);
    return {
      risco,
      nome: nomeRisco(risco),
      grupo,
      score,
      tier: scoreTier(score),
      prioridade: computePrioriz(risco),
      dono: dono && (fichaPorChave.get(chaveDoNome(dono)) ?? dono),
      caminhos,
      objetivos: [...new Set(caminhos.flatMap(c => c.objetivo ?? []))],
      forma: decisao ? (decisao === 'mitigado' ? 'concluida' : 'a_fazer') : formaDoTratamento(t),
      tratamento: decisao ? ROTULO_SITUACAO[decisao].toLowerCase()
        : espera ? `iniciativa ${ROTULO_STATUS_INICIATIVA[espera.status].toLowerCase()}`
          : textoTratamento(t, iniciativas),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Filtro: um só para os três modos                                    */
/* ------------------------------------------------------------------ */

/** O que ainda falta preencher num risco — as mesmas quatro contas de "Faltam dados". */
export type Falta = 'nota' | 'resposta' | 'dono' | 'exposicao';
export const FALTAS: readonly Falta[] = ['nota', 'resposta', 'dono', 'exposicao'];
export const ROTULO_FALTA: Record<Falta, string> = {
  nota: 'Nota P × I', resposta: 'Resposta', dono: 'Dono', exposicao: 'Exposição em R$',
};

/** Vazio ('') em qualquer campo = sem recorte por ele. */
export interface FiltroRiscos {
  busca: string;
  grupo: GrupoFila | '';
  area: string;
  categoria: string;
  falta: Falta | '';
}

export const FILTRO_VAZIO: FiltroRiscos = { busca: '', grupo: '', area: '', categoria: '', falta: '' };

export function temFiltro(f: FiltroRiscos): boolean {
  return f.busca.trim() !== '' || f.grupo !== '' || f.area !== '' || f.categoria !== '' || f.falta !== '';
}

export function semCampo(l: LinhaRisco, falta: Falta): boolean {
  if (falta === 'nota') return l.score == null;
  if (falta === 'resposta') return !(l.risco.resposta ?? '').trim();
  if (falta === 'dono') return !l.dono;
  return l.risco.exposicao_rs == null;
}

/**
 * O risco passa no filtro? A busca, sem acento e sem caixa, olha também o que
 * foi feito, a iniciativa, o objetivo e o dono. `comGrupo = false` é a base das
 * pílulas: a contagem de cada estado respeita os outros filtros, nunca ela.
 */
export function noFiltro(l: LinhaRisco, f: FiltroRiscos, comGrupo = true): boolean {
  if (comGrupo && f.grupo && l.grupo !== f.grupo) return false;
  if (f.area && l.risco.area !== f.area) return false;
  if (f.categoria && l.risco.categoria !== f.categoria) return false;
  if (f.falta && !semCampo(l, f.falta)) return false;
  const q = normalizarBusca(f.busca.trim());
  return !q || normalizarBusca([
    l.nome, l.risco.area, l.risco.rotina, l.risco.categoria, l.dono ?? '',
    ...l.caminhos.flatMap(c => [c.acao.descricao, c.iniciativa?.nome ?? '', c.objetivo?.descricao ?? '']),
  ].join('\n')).includes(q);
}

export function contarGrupos(linhas: readonly LinhaRisco[]): Record<GrupoFila, number> {
  const n = Object.fromEntries(GRUPOS_FILA.map(g => [g, 0])) as Record<GrupoFila, number>;
  for (const l of linhas) if (l.grupo) n[l.grupo]++;
  return n;
}

/**
 * Os valores de um campo para o `<select>`. O escolhido fica na lista mesmo sem
 * nenhum risco: sem a opção dele o select mostraria "Todas", com a tela filtrada.
 */
export function opcoesDoCampo(linhas: readonly LinhaRisco[], campo: 'area' | 'categoria', escolhido: string): string[] {
  return [...new Set([...linhas.map(l => l.risco[campo]), escolhido])]
    .filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/* ------------------------------------------------------------------ */
/* Ordem                                                               */
/* ------------------------------------------------------------------ */

/** Da mais crítica para a menos; sem nota por último, e empate pelo nome. */
export function porCriticidade(a: LinhaRisco, b: LinhaRisco): number {
  if ((a.score == null) !== (b.score == null)) return a.score == null ? 1 : -1;
  return (b.score ?? 0) - (a.score ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR');
}

export type ColunaRisco = 'risco' | 'criticidade' | 'tratamento' | 'objetivo' | 'dono' | 'prioridade';
export interface OrdemRiscos { coluna: ColunaRisco; dir: 'asc' | 'desc' }

const VALOR: Record<ColunaRisco, (l: LinhaRisco) => string | number | null> = {
  risco: l => l.nome,
  criticidade: l => l.score,
  tratamento: l => l.grupo && GRUPOS_FILA.indexOf(l.grupo),
  objetivo: l => l.objetivos[0]?.descricao ?? null,
  dono: l => l.dono,
  prioridade: l => l.prioridade,
};

/**
 * A ordem da Tabela. Vazio fica no fim nas duas direções, e o encerrado depois
 * de todos: inverter a coluna não pode trazer para o topo o que falta preencher
 * nem o que já saiu do radar. Empate é da criticidade.
 */
export function ordenarRiscos(linhas: readonly LinhaRisco[], { coluna, dir }: OrdemRiscos): LinhaRisco[] {
  const sinal = dir === 'asc' ? 1 : -1;
  return [...linhas].sort((a, b) => {
    if ((a.grupo == null) !== (b.grupo == null)) return a.grupo == null ? 1 : -1;
    const x = VALOR[coluna](a);
    const y = VALOR[coluna](b);
    if (x == null || y == null) return x === y ? porCriticidade(a, b) : x == null ? 1 : -1;
    const d = typeof x === 'number' ? x - Number(y) : x.localeCompare(String(y), 'pt-BR');
    return d * sinal || porCriticidade(a, b);
  });
}
