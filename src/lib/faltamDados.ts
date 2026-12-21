import type { Iniciativa, Kr, Marco, Medicao, ModoRisco, Objetivo, Pessoa, RiskRecord, Tab } from '../types';
import {
  exposicaoResidual, iniciativaAtiva, riscosMapeados, saudeObjetivos,
} from './portfolioMetrics';
import { dataPlanoMarco } from './marcos';

/**
 * "Faltam dados": o que está em branco e IMPEDE uma conta do Painel. Cada item
 * diz quantos já têm o campo e para onde ir preencher. Função pura — o rótulo é
 * daqui, o botão é de quem renderiza (`<FaltamDados>`).
 *
 * Nada aqui vira zero: "valor de impacto 0/24" é a causa de "R$ 0" nunca
 * aparecer no tile, e é por isso que o item existe.
 */
export type ChaveFaltaDado =
  | 'marco_data' | 'impacto_valor' | 'exposicao_valor' | 'medicao_indicador'
  | 'capacidade_pessoa' | 'risco_pxi' | 'iniciativa_esforco' | 'iniciativa_objetivo'
  | 'prio_esforco' | 'prio_impacto';

export interface FaltaDado {
  chave: ChaveFaltaDado;
  rotulo: string;
  feitos: number;
  total: number;
  /** Aba de quem preenche. */
  destino: Tab;
  /** Em que leitura a aba Riscos abre: o campo se preenche na Tabela. */
  modo?: ModoRisco;
}

export interface EntradaFaltaDados {
  objetivos: Objetivo[];
  krs: Kr[];
  medicoes: Medicao[];
  iniciativas: Iniciativa[];
  marcos: Marco[];
  pessoas: Pessoa[];
  riscos: Array<Pick<RiskRecord, 'risco'> & Partial<RiskRecord>>;
}

/** Os itens do Painel, na ordem em que a pergunta aparece na tela. */
export function faltamDadosDoPainel(e: EntradaFaltaDados): FaltaDado[] {
  const ativas = e.iniciativas.filter(iniciativaAtiva);
  const marcosVivos = e.marcos.filter(m => m.status !== 'cancelado');
  const so = saudeObjetivos(e.objetivos, e.medicoes, e.krs);
  // Mesma régua do tile "Exposição ainda aberta" do Painel (`exposicaoResidual`):
  // o número do painel e o desta linha precisam ser a mesma conta.
  const exp = exposicaoResidual(e.riscos as Parameters<typeof exposicaoResidual>[0]);
  const mapeados = riscosMapeados(e.riscos);
  const pessoasAtivas = e.pessoas.filter(p => p.ativo);

  return [
    {
      chave: 'marco_data', rotulo: 'Data nos marcos', destino: 'iniciativas',
      feitos: marcosVivos.filter(m => dataPlanoMarco(m) != null).length, total: marcosVivos.length,
    },
    {
      chave: 'impacto_valor', rotulo: 'Valor de impacto das ativas', destino: 'iniciativas',
      feitos: ativas.filter(i => i.impacto_rs != null).length, total: ativas.length,
    },
    {
      chave: 'exposicao_valor', rotulo: 'Exposição em R$ dos abertos', destino: 'registro', modo: 'tabela',
      feitos: exp.riscos - exp.semValor, total: exp.riscos,
    },
    {
      chave: 'medicao_indicador', rotulo: 'Objetivos com KR medido', destino: 'objetivos',
      feitos: so.ativos - so.semIndicador - so.semMedicao, total: so.ativos,
    },
    {
      chave: 'capacidade_pessoa', rotulo: 'Capacidade das pessoas', destino: 'pessoas',
      feitos: pessoasAtivas.filter(p => p.dias_projeto_mes != null).length, total: pessoasAtivas.length,
    },
    {
      chave: 'risco_pxi', rotulo: 'P × I dos riscos', destino: 'registro', modo: 'tabela',
      feitos: mapeados.filter(r => r.probab != null && r.impact != null).length, total: mapeados.length,
    },
  ];
}

/** Os itens da aba Iniciativas (e da Matriz): o que a priorização precisa. */
export function faltamDadosDasIniciativas(e: Pick<EntradaFaltaDados, 'iniciativas' | 'marcos'>): FaltaDado[] {
  const ativas = e.iniciativas.filter(iniciativaAtiva);
  const marcosVivos = e.marcos.filter(m => m.status !== 'cancelado');
  return [
    {
      chave: 'marco_data', rotulo: 'Marco com data', destino: 'iniciativas',
      feitos: marcosVivos.filter(m => dataPlanoMarco(m) != null).length, total: marcosVivos.length,
    },
    {
      chave: 'impacto_valor', rotulo: 'Valor de impacto das ativas', destino: 'iniciativas',
      feitos: ativas.filter(i => i.impacto_rs != null).length, total: ativas.length,
    },
    {
      chave: 'iniciativa_esforco', rotulo: 'Dias de esforço', destino: 'iniciativas',
      feitos: ativas.filter(i => i.esforco_dias != null).length, total: ativas.length,
    },
    {
      chave: 'iniciativa_objetivo', rotulo: 'Objetivo vinculado', destino: 'iniciativas',
      feitos: ativas.filter(i => !!i.objetivo_id).length, total: ativas.length,
    },
  ];
}

/**
 * O que a matriz de Priorização precisa: esforço e impacto (1–5) em cada
 * iniciativa que concorre ao ranking. Sem eles a iniciativa não tem ponto no
 * gráfico — por isso aparece aqui, e não como bolha em zero. Canceladas ficam
 * fora, como no ranking.
 */
export function faltamDadosDaPriorizacao(iniciativas: Iniciativa[]): Array<FaltaDado & { ids: string[] }> {
  const vivas = iniciativas.filter(i => i.status !== 'cancelada');
  const sem = (campo: 'esforco' | 'impacto2') => vivas.filter(i => i[campo] == null).map(i => i.id);
  const semEsforco = sem('esforco');
  const semImpacto = sem('impacto2');
  return [
    {
      chave: 'prio_esforco', rotulo: 'Esforço (1–5)', destino: 'priorizacao',
      feitos: vivas.length - semEsforco.length, total: vivas.length, ids: semEsforco,
    },
    {
      chave: 'prio_impacto', rotulo: 'Impacto (1–5)', destino: 'priorizacao',
      feitos: vivas.length - semImpacto.length, total: vivas.length, ids: semImpacto,
    },
  ];
}
