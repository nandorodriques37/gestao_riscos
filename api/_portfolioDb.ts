// Camada de dados do portfólio: objetivo → iniciativa → marco, mais as ações
// que ligam risco a iniciativa. Todas descritas sobre `_table.ts`, com
// as regras de integridade que o banco sozinho não expressa.
//
// A tabela de riscos (`risk_records`) continua em `_db.ts` — `acoes_risco`
// apenas a referencia.
import type { Sql } from './_db.js';
import { makeTable, type Tabela } from './_table.js';
import { acoesRiscoSobreTasks } from './_trabalhoDb.js';
import { notas, ensureNotasSchema, validarNota } from './_notasDb.js';
import type {
  Pessoa, Objetivo, Kr, Medicao, Iniciativa, Marco, AcaoRisco, Nota, PortfolioBundle,
} from '../src/types.js';
import { LIMITE_KRS } from '../src/types.js';

export { notas };

export const pessoas: Tabela<Pessoa> = makeTable<Pessoa>({
  nome: 'pessoas',
  campos: [
    { nome: 'nome', tipo: 'text' },
    { nome: 'papel', tipo: 'text' },
    { nome: 'area', tipo: 'text' },
    { nome: 'dias_projeto_mes', tipo: 'numeric' },
    { nome: 'ativo', tipo: 'bool', padrao: true },
  ],
});

export const objetivos: Tabela<Objetivo> = makeTable<Objetivo>({
  nome: 'objetivos',
  ordenavel: true,
  campos: [
    { nome: 'horizonte', tipo: 'text' },
    { nome: 'descricao', tipo: 'text' },
    { nome: 'indicador', tipo: 'text' },
    { nome: 'unidade', tipo: 'text' },
    { nome: 'baseline', tipo: 'numeric' },
    { nome: 'meta', tipo: 'numeric' },
    { nome: 'prazo', tipo: 'date' },
    { nome: 'dono_id', tipo: 'uuid', ref: { tabela: 'pessoas', onDelete: 'set null' } },
    { nome: 'status', tipo: 'text' },
  ],
});

/**
 * Resultado-chave do objetivo, de 1 a 3. Antes dele o objetivo tinha um
 * indicador só, em colunas próprias; `krsDoIndicador` (`_migracaoKrs.ts`)
 * copiou esse indicador para o KR 1 de cada objetivo, uma vez.
 */
export const krs: Tabela<Kr> = makeTable<Kr>({
  nome: 'krs',
  ordenavel: true,
  indices: ['objetivo_id'],
  campos: [
    { nome: 'objetivo_id', tipo: 'uuid', ref: { tabela: 'objetivos', onDelete: 'cascade' } },
    { nome: 'titulo', tipo: 'text' },
    { nome: 'descricao', tipo: 'text' },
    { nome: 'fonte', tipo: 'text' },
    { nome: 'unidade', tipo: 'text' },
    { nome: 'baseline', tipo: 'numeric' },
    { nome: 'meta', tipo: 'numeric' },
    { nome: 'inicio', tipo: 'date' },
    { nome: 'prazo', tipo: 'date' },
  ],
});

/**
 * Leitura do indicador de um objetivo numa data. Linha por leitura, para a
 * série existir — um campo `valor_atual` no objetivo seria sobrescrito a cada
 * medição e apagaria a tendência, que é o que interessa.
 */
export const medicoes: Tabela<Medicao> = makeTable<Medicao>({
  nome: 'medicoes',
  ordenavel: true,
  campos: [
    { nome: 'objetivo_id', tipo: 'uuid', ref: { tabela: 'objetivos', onDelete: 'cascade' } },
    // A leitura é do KR: excluir o KR leva a série junto. Nulo = leitura de
    // antes dos KRs, que conta para o primeiro KR do objetivo.
    { nome: 'kr_id', tipo: 'uuid', ref: { tabela: 'krs', onDelete: 'cascade' } },
    { nome: 'data', tipo: 'date' },
    { nome: 'valor', tipo: 'numeric' },
    { nome: 'obs', tipo: 'text' },
  ],
});

export const iniciativas: Tabela<Iniciativa> = makeTable<Iniciativa>({
  nome: 'iniciativas',
  ordenavel: true,
  indices: ['objetivo_id', 'dono_id'],
  campos: [
    // `restrict`: apagar um objetivo que ainda tem iniciativa deve falhar com
    // mensagem, não levar o portfólio junto em cascata.
    { nome: 'objetivo_id', tipo: 'uuid', ref: { tabela: 'objetivos', onDelete: 'restrict' } },
    // `set null`: excluir o KR não apaga a iniciativa; ela volta a "não move
    // nenhum KR" e ganha o pino de vínculo fraco.
    { nome: 'kr_id', tipo: 'uuid', ref: { tabela: 'krs', onDelete: 'set null' } },
    { nome: 'nome', tipo: 'text' },
    { nome: 'descricao', tipo: 'text' },
    { nome: 'vetor', tipo: 'text' },
    { nome: 'fonte', tipo: 'text' },
    { nome: 'dono_id', tipo: 'uuid', ref: { tabela: 'pessoas', onDelete: 'set null' } },
    { nome: 'recurso', tipo: 'text' },
    { nome: 'esforco', tipo: 'numeric' },
    { nome: 'impacto2', tipo: 'numeric' },
    { nome: 'gravidade', tipo: 'numeric' },
    { nome: 'esforco_dias', tipo: 'numeric' },
    { nome: 'impacto_rs', tipo: 'numeric' },
    { nome: 'confianca_impacto', tipo: 'text' },
    { nome: 'inicio', tipo: 'date' },
    { nome: 'fim_plano_original', tipo: 'date' },
    { nome: 'fim_plano_atual', tipo: 'date' },
    { nome: 'fim_real', tipo: 'date' },
    // Por que o fim mudou. Exigido ao mover um fim já planejado, como no marco.
    { nome: 'motivo_replanejamento', tipo: 'text' },
    { nome: 'status', tipo: 'text' },
    { nome: 'resultado', tipo: 'text' },
    { nome: 'obs', tipo: 'text' },
  ],
});

export const marcos: Tabela<Marco> = makeTable<Marco>({
  nome: 'marcos',
  ordenavel: true,
  indices: ['iniciativa_id'],
  campos: [
    { nome: 'iniciativa_id', tipo: 'uuid', ref: { tabela: 'iniciativas', onDelete: 'cascade' } },
    { nome: 'nome', tipo: 'text' },
    { nome: 'criterio_aceite', tipo: 'text' },
    { nome: 'data_plano_original', tipo: 'date' },
    { nome: 'data_plano_atual', tipo: 'date' },
    { nome: 'data_real', tipo: 'date' },
    { nome: 'status', tipo: 'text' },
    { nome: 'motivo_replanejamento', tipo: 'text' },
    { nome: 'obs', tipo: 'text' },
  ],
});

/**
 * CONGELADA. As mitigações passaram a viver em `tasks` — tarefa e mitigação são
 * a mesma coisa, distinguidas por `risco_id` estar preenchido ou não. Ninguém
 * escreve mais aqui: quem serve a entidade é `acoesRiscoSobreTasks`, e esta
 * definição continua existindo por dois motivos — é a origem da cópia única
 * (`unificarTrabalho`) e as linhas antigas ficam, como `acoes_itens` antes
 * dela. Não apagar a tabela.
 */
export const acoesRiscoCongelada: Tabela<AcaoRisco> = makeTable<AcaoRisco>({
  nome: 'acoes_risco',
  ordenavel: true,
  indices: ['risco_id', 'iniciativa_id'],
  campos: [
    { nome: 'risco_id', tipo: 'uuid', ref: { tabela: 'risk_records', onDelete: 'cascade' } },
    // Nulo = mitigação pequena e autônoma. Preenchido = executada dentro de uma
    // iniciativa. `set null` porque apagar a iniciativa não apaga a mitigação:
    // ela volta a ser autônoma e continua cobrando o risco.
    { nome: 'iniciativa_id', tipo: 'uuid', ref: { tabela: 'iniciativas', onDelete: 'set null' } },
    { nome: 'descricao', tipo: 'text' },
    { nome: 'dono_id', tipo: 'uuid', ref: { tabela: 'pessoas', onDelete: 'set null' } },
    { nome: 'prazo', tipo: 'date' },
    { nome: 'indicador_sucesso', tipo: 'text' },
    { nome: 'status', tipo: 'text' },
    // Bookkeeping da migração, não campo de domínio: sem esta marca uma ação
    // que o gestor decidiu manter fica igual a uma que ele ainda não olhou, e
    // a fila de triagem nunca esvazia.
    { nome: 'triagem', tipo: 'text' },
  ],
});

/**
 * A entidade "ação de risco", onde quer que ela esteja armazenada. Hoje é a
 * projeção sobre `tasks`; quem escreve mitigação (extração dos planos,
 * promoção da triagem, editor do plano de ação) passa por aqui e não precisa
 * saber disso.
 */
export const acoesRisco: Tabela<AcaoRisco> = acoesRiscoSobreTasks;

/** Entidades expostas na rota, pelo nome que aparece na URL. */
export const ENTIDADES = {
  pessoas,
  objetivos,
  krs,
  medicoes,
  iniciativas,
  marcos,
  'acoes-risco': acoesRisco,
  // Fora do `listPortfolio` de propósito: texto longo não vai no polling.
  notas,
} as const;

export type NomeEntidade = keyof typeof ENTIDADES;

export function ehEntidade(nome: string): nome is NomeEntidade {
  return Object.prototype.hasOwnProperty.call(ENTIDADES, nome);
}

/**
 * Cria as tabelas do portfólio em ordem de dependência. `risk_records` já
 * precisa existir — `acoes_risco.risco_id` a referencia — então `ensureSchema`
 * de `_db.ts` roda antes desta.
 */
export async function ensurePortfolioSchema(sql: Sql): Promise<void> {
  await pessoas.ensure(sql);
  await objetivos.ensure(sql);
  // Antes de `medicoes` e `iniciativas`: as duas ganharam `kr_id`.
  await krs.ensure(sql);
  await medicoes.ensure(sql);
  await iniciativas.ensure(sql);
  await marcos.ensure(sql);
  await acoesRiscoCongelada.ensure(sql);
  // Páginas da aba Anotações e as imagens delas. Sem chave para nenhuma tabela
  // acima; ficam aqui para a sequência continuar existindo só em `ensureTudo`.
  await ensureNotasSchema(sql);
}

/** Todas as listas de uma vez — o front faz um polling só sobre este pacote. */
export async function listPortfolio(sql: Sql): Promise<PortfolioBundle> {
  const [p, o, k, med, i, m, a] = await Promise.all([
    pessoas.list(sql),
    objetivos.list(sql),
    krs.list(sql),
    medicoes.list(sql),
    iniciativas.list(sql),
    marcos.list(sql),
    acoesRisco.list(sql),
  ]);
  return { pessoas: p, objetivos: o, krs: k, medicoes: med, iniciativas: i, marcos: m, acoes_risco: a };
}

/* ------------------------------------------------------------------------ */
/* Regras de integridade                                                     */
/* ------------------------------------------------------------------------ */

/**
 * Status a partir dos quais a iniciativa precisa ter ao menos um marco.
 * `backlog` ainda é ideia; `cancelada` precisa poder ser marcada mesmo numa
 * iniciativa que nunca ganhou marco — travar isso deixaria lixo vivo no
 * portfólio.
 */
const STATUS_EXIGE_MARCO = new Set(['aprovada', 'em_execucao', 'pausada', 'concluida']);

function vazio(v: unknown): boolean {
  return v == null || (typeof v === 'string' && v.trim() === '');
}

/** Valor após o patch: o que veio no patch, ou o que já estava. */
function efetivo(patch: Record<string, unknown>, atual: Record<string, unknown> | null, campo: string): unknown {
  return campo in patch ? patch[campo] : atual?.[campo];
}

async function contarMarcos(sql: Sql, iniciativaId: string): Promise<number> {
  const rows = await sql('select count(*)::int as count from marcos where iniciativa_id = $1', [iniciativaId]);
  return Number(rows[0]?.count ?? 0);
}

/**
 * Regras 1 e 2 do prompt. Devolve a mensagem de erro, ou `null` quando passa.
 * `atual` é nulo na criação.
 */
export async function validarIniciativa(
  sql: Sql, patch: Record<string, unknown>, atual: Iniciativa | null,
): Promise<string | null> {
  const registro = atual as unknown as Record<string, unknown> | null;

  // 1 — iniciativa sem objetivo não pode ser salva.
  if (vazio(efetivo(patch, registro, 'objetivo_id'))) {
    return 'Iniciativa precisa estar ligada a um objetivo.';
  }

  // 2 — aprovada ou além exige ao menos um marco. Vale para quem MUDA o
  // status (ou cria já nele), como diz a mensagem: cobrar em toda gravação
  // travava o replanejamento e qualquer edição da iniciativa antiga que nasceu
  // sem marco, sem que ninguém estivesse mudando o status.
  const status = String(efetivo(patch, registro, 'status') ?? '');
  const mudaStatus = !atual || ('status' in patch && String(patch.status ?? '') !== String(atual.status ?? ''));
  if (mudaStatus && STATUS_EXIGE_MARCO.has(status)) {
    const total = atual ? await contarMarcos(sql, atual.id) : 0;
    if (total === 0) {
      return `Iniciativa em "${status}" precisa de pelo menos um marco. Cadastre o primeiro marco antes de mudar o status.`;
    }
  }

  // 3 — mover um fim já planejado é replanejar, e replanejar exige motivo,
  // como no marco. O motivo tem de vir NESTE patch: o da vez anterior não
  // explica a mudança de agora. Preencher o fim pela primeira vez não conta.
  if (atual && 'fim_plano_atual' in patch) {
    const nova = String(patch.fim_plano_atual ?? '');
    const antes = vazio(atual.fim_plano_atual)
      ? (vazio(nova) ? '' : String(atual.fim_plano_original ?? ''))
      : String(atual.fim_plano_atual);
    if (antes !== '' && nova !== antes && vazio(patch.motivo_replanejamento)) {
      return 'Mudar o fim planejado exige preencher o motivo do replanejamento.';
    }
  }
  return null;
}

/**
 * Regras 3 e 4 do prompt. Devolve a mensagem de erro, ou `null` quando passa.
 * `atual` é nulo na criação — no primeiro salvamento nada é imutável ainda.
 */
export function validarMarco(patch: Record<string, unknown>, atual: Marco | null): string | null {
  if (!atual) return null;

  // 3 — a data original é a régua do atraso; mexer nela apagaria o histórico.
  if ('data_plano_original' in patch && !vazio(atual.data_plano_original)) {
    const nova = patch.data_plano_original ?? null;
    if (String(nova ?? '') !== String(atual.data_plano_original ?? '')) {
      return 'A data planejada original não pode ser alterada depois de gravada — é contra ela que o atraso é medido.';
    }
  }

  // 4 — mover a data atual é replanejar, e replanejar exige justificativa.
  // Preencher pela primeira vez não é replanejamento.
  if ('data_plano_atual' in patch && !vazio(atual.data_plano_atual)) {
    const nova = String(patch.data_plano_atual ?? '');
    if (nova !== String(atual.data_plano_atual ?? '')) {
      const motivo = efetivo(patch, atual as unknown as Record<string, unknown>, 'motivo_replanejamento');
      if (vazio(motivo)) {
        return 'Replanejar a data exige preencher o motivo do replanejamento.';
      }
    }
  }
  return null;
}

/**
 * Medição só vale com objetivo, data e valor. Sem os três ela não entra em
 * nenhuma série — viraria uma linha invisível que ninguém consegue corrigir
 * depois, porque não aparece em gráfico nenhum.
 */
export function validarMedicao(
  patch: Record<string, unknown>, atual: Medicao | null,
): string | null {
  const registro = atual as unknown as Record<string, unknown> | null;
  if (vazio(efetivo(patch, registro, 'objetivo_id'))) {
    return 'Medição precisa estar ligada a um objetivo.';
  }
  if (vazio(efetivo(patch, registro, 'data'))) {
    return 'Medição precisa de uma data — sem ela não há série.';
  }
  if (vazio(efetivo(patch, registro, 'valor'))) {
    return 'Medição precisa de um valor.';
  }
  return null;
}

/**
 * Regras do resultado-chave. Devolve a mensagem de erro, ou `null` quando passa.
 *
 * - nasce num objetivo e não muda de objetivo: as leituras e as iniciativas
 *   que apontam para ele passariam a medir outro objetivo, caladas;
 * - diz o que mede (título): KR sem título é uma barra sem nome;
 * - no máximo `LIMITE_KRS` por objetivo — mais que isso dilui o foco que o KR
 *   existe para dar;
 * - o prazo não vem antes do ponto de partida, senão a trilha anda para trás.
 *
 * Ponto de partida e meta podem faltar: KR assim é "Meta vaga" na revisão, que
 * cobra quem preenche. Travar a gravação impediria anotar o KR que ainda está
 * sendo definido.
 */
export async function validarKr(
  sql: Sql, patch: Record<string, unknown>, atual: Kr | null,
): Promise<string | null> {
  const registro = atual as unknown as Record<string, unknown> | null;
  const objetivoId = efetivo(patch, registro, 'objetivo_id');
  if (vazio(objetivoId)) return 'O KR precisa estar ligado a um objetivo.';
  if (atual && 'objetivo_id' in patch && String(patch.objetivo_id ?? '') !== String(atual.objetivo_id ?? '')) {
    return 'O KR não muda de objetivo: as leituras e as iniciativas dele iriam junto. Crie um KR no outro objetivo.';
  }
  if (vazio(efetivo(patch, registro, 'titulo'))) return 'Diga o que o KR mede.';
  const inicio = efetivo(patch, registro, 'inicio');
  const prazo = efetivo(patch, registro, 'prazo');
  if (!vazio(inicio) && !vazio(prazo) && String(prazo) < String(inicio)) {
    return 'O prazo do KR vem antes do ponto de partida.';
  }
  if (!atual) {
    const rows = await sql('select count(*)::int as count from krs where objetivo_id = $1', [String(objetivoId)]);
    if (Number(rows[0]?.count ?? 0) >= LIMITE_KRS) {
      return `O objetivo já tem ${LIMITE_KRS} KRs. Junte ou exclua um antes de criar outro.`;
    }
  }
  return null;
}

/**
 * Quem aponta para um KR (leitura, iniciativa) aponta para um KR do PRÓPRIO
 * objetivo. Só confere quando o patch mexe no KR ou no objetivo — gravar o
 * nome de uma iniciativa não relê o KR.
 */
async function krDeOutroObjetivo(
  sql: Sql, patch: Record<string, unknown>, atual: Record<string, unknown> | null, quem: string,
): Promise<string | null> {
  if (!('kr_id' in patch) && !('objetivo_id' in patch)) return null;
  const krId = efetivo(patch, atual, 'kr_id');
  if (vazio(krId)) return null;
  const kr = await krs.byId(sql, String(krId));
  if (!kr) return 'KR não encontrado.';
  if (kr.objetivo_id !== String(efetivo(patch, atual, 'objetivo_id') ?? '')) {
    return `${quem} aponta para o KR de outro objetivo. Ao escolher o KR, mude o objetivo junto.`;
  }
  return null;
}

/**
 * Escolhe o validador da entidade. Ponto único de despacho de propósito: a rota
 * de produção e o plugin de dev montavam cada um a sua cadeia de `if`, e uma
 * regra nova entrava só em metade dos ambientes — foi exatamente o que
 * aconteceu quando `medicoes` nasceu.
 */
export async function validarEntidade(
  sql: Sql, nome: string, dados: Record<string, unknown>, atual: unknown,
): Promise<string | null> {
  if (nome === 'acoes-risco' && dados.iniciativa_id) {
    const anterior = atual as AcaoRisco | null;
    if (dados.iniciativa_id !== anterior?.iniciativa_id) {
      if ((dados.status ?? anterior?.status) === 'cancelada') return 'Reative a ação antes de vinculá-la.';
      const iniciativa = await iniciativas.byId(sql, String(dados.iniciativa_id));
      if (!iniciativa) return 'Iniciativa não encontrada.';
      if (iniciativa.status === 'cancelada' || iniciativa.status === 'concluida') return 'Escolha uma iniciativa que ainda esteja ativa.';
    }
  }
  if (nome === 'iniciativas') {
    return await validarIniciativa(sql, dados, atual as Iniciativa | null)
      ?? krDeOutroObjetivo(sql, dados, atual as Record<string, unknown> | null, 'A iniciativa');
  }
  if (nome === 'krs') return validarKr(sql, dados, atual as Kr | null);
  if (nome === 'marcos') return validarMarco(dados, atual as Marco | null);
  if (nome === 'medicoes') {
    return validarMedicao(dados, atual as Medicao | null)
      ?? krDeOutroObjetivo(sql, dados, atual as Record<string, unknown> | null, 'A leitura');
  }
  if (nome === 'notas') return validarNota(dados, atual as Nota | null);
  return null;
}

/* ------------------------------------------------------------------------ */
/* Backup                                                                    */
/* ------------------------------------------------------------------------ */

/** Quantas ações de risco existem — usado pelo guarda do /api/restore. */
export async function contarAcoesRisco(sql: Sql): Promise<number> {
  // Conta onde as mitigações vivem hoje (`tasks` com risco), não na tabela
  // congelada — senão o guarda do restore leria zero e liberaria o que existe
  // justamente para impedir.
  const rows = await sql(
    'select count(*)::int as count from tasks where risco_id is not null',
  );
  return Number(rows[0]?.count ?? 0);
}

export interface Backup {
  gerado_em: string;
  risk_records: Record<string, unknown>[];
  tasks: Record<string, unknown>[];
  task_attachments: Record<string, unknown>[];
  pessoas: Pessoa[];
  objetivos: Objetivo[];
  iniciativas: Iniciativa[];
  marcos: Marco[];
  acoes_risco: AcaoRisco[];
  notas: Nota[];
  /** Metadado das imagens das páginas; `dados` só com `?anexos=1`. */
  nota_imagens: Record<string, unknown>[];
}

/**
 * Dump completo, para guardar antes de qualquer migração. Os bytes dos anexos
 * ficam de fora por padrão: são base64 de até 3 MB cada e inchariam o arquivo
 * sem necessidade para o que este backup existe — provar que nenhum registro
 * de risco ou tarefa se perdeu.
 */
export async function backup(sql: Sql, incluirAnexos = false): Promise<Backup> {
  const colunasAnexo = incluirAnexos
    ? 'id, task_id, position, nome, mime, tamanho, dados, created_at'
    : 'id, task_id, position, nome, mime, tamanho, created_at';
  const colunasImagemNota = incluirAnexos
    ? 'id, nota_id, nome, mime, tamanho, dados, autor, created_at'
    : 'id, nota_id, nome, mime, tamanho, autor, created_at';
  const [riscos, tarefas, anexos, portfolio, paginas, imagensNota] = await Promise.all([
    sql('select * from risk_records order by position asc, created_at asc'),
    sql('select * from tasks order by position asc, created_at asc'),
    sql(`select ${colunasAnexo} from task_attachments order by task_id, position`),
    listPortfolio(sql),
    notas.list(sql),
    sql(`select ${colunasImagemNota} from nota_imagens order by nota_id, created_at`),
  ]);
  return {
    gerado_em: new Date().toISOString(),
    risk_records: riscos,
    tasks: tarefas,
    task_attachments: anexos,
    ...portfolio,
    notas: paginas,
    nota_imagens: imagensNota,
  };
}
