// Cliente HTTP do portfólio. Uma rota só (`/api/portfolio`) atende as cinco
// entidades, então este módulo é bem mais fino que `api.ts` e `tasksApi.ts`.
import type { Objetivo, PortfolioBundle } from '../types';
import { cabecalhosDeEscrita } from './autor';

const BASE = '/api/portfolio';

/** Nome da entidade na URL. `acoes_risco` vira `acoes-risco`. */
export type EntidadeUrl = 'pessoas' | 'objetivos' | 'krs' | 'medicoes' | 'iniciativas' | 'marcos' | 'acoes-risco';

/** Outra pessoa gravou entre a leitura e a escrita (concorrência otimista). */
export class PortfolioConflictError extends Error {
  atual: unknown;
  constructor(atual: unknown) {
    const mensagem = atual && typeof atual === 'object' && 'error' in atual && typeof atual.error === 'string'
      ? atual.error : 'Este registro foi alterado por outra pessoa enquanto você editava.';
    super(mensagem);
    this.name = 'PortfolioConflictError';
    this.atual = atual;
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // corpo não-JSON — mantém a mensagem padrão
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function fetchPortfolio(): Promise<PortfolioBundle> {
  return parse(await fetch(BASE));
}

export async function createEntidadeApi<T>(entidade: EntidadeUrl, data: Record<string, unknown>): Promise<T> {
  return parse(await fetch(`${BASE}/${entidade}`, {
    method: 'POST',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify(data),
  }));
}

export async function patchEntidadeApi<T>(
  entidade: EntidadeUrl, id: string, patch: Record<string, unknown>, expectedVersion?: number,
): Promise<T> {
  const res = await fetch(`${BASE}/${entidade}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify({ ...patch, expectedVersion }),
  });
  if (res.status === 409) throw new PortfolioConflictError(await res.json());
  return parse(res);
}

export async function deleteEntidadeApi(entidade: EntidadeUrl, id: string): Promise<void> {
  await parse(await fetch(`${BASE}/${entidade}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: cabecalhosDeEscrita(),
  }));
}

export interface ResultadoMigracao {
  riscosVarridos: number;
  riscosComPlano: number;
  acoesCriadas: number;
  acoesJaExistiam: number;
  pessoasCriadas: number;
  nomesCriados: string[];
}

/** Extrai os planos de ação dos riscos. Idempotente — só insere. */
export async function migrarAcoesApi(): Promise<ResultadoMigracao> {
  return parse(await fetch(`${BASE}/migrar-acoes`, { method: 'POST' }));
}

export interface ResultadoPromocao {
  objetivoId: string;
  objetivoCriado: boolean;
  iniciativasCriadas: number;
  jaPromovidas: number;
  semRiscoDeOrigem: number;
  comStatusHerdadoEmObs: number;
  nomes: string[];
}

export interface ResultadoMesclagem {
  /** Linhas que trocaram de dono, somando todas as tabelas. */
  movidas: number;
}

/**
 * Junta duas fichas da mesma pessoa. Roda no servidor porque quem sabe quais
 * tabelas apontam para `pessoas` é o esquema — a versão que vivia na tela não
 * conhecia as tarefas livres, que agora também têm dono.
 */
export async function mesclarPessoasApi(destino: string, origem: string): Promise<ResultadoMesclagem> {
  return parse(await fetch(`${BASE}/mesclar-pessoas`, {
    method: 'POST',
    headers: cabecalhosDeEscrita(),
    body: JSON.stringify({ destino, origem }),
  }));
}

/** Promove a iniciativa as ações marcadas na triagem. Idempotente. */
export async function promoverTriagemApi(): Promise<ResultadoPromocao> {
  return parse(await fetch(`${BASE}/promover-triagem`, { method: 'POST' }));
}


export interface SalvarRiscoPedido {
  chave: string; riscoId: string; expectedVersion: number; patch: Partial<import('../types').RiskRecord>;
  base: import('./planoDeAcao').LinhaPlano[]; atual: import('./planoDeAcao').LinhaPlano[];
}
export interface RiscoSalvo {
  record: import('../types').StoredRiskRecord; plano: import('./planoDeAcao').ResultadoSalvar;
  acoes: import('../types').AcaoRisco[];
}
async function operacao<T>(rota: string, dados: unknown): Promise<T> {
  const res = await fetch(BASE + '/' + rota, { method: 'POST', headers: cabecalhosDeEscrita(), body: JSON.stringify(dados) });
  if (res.status === 409) throw new PortfolioConflictError(await res.json());
  return parse(res);
}
export const salvarRiscoApi = (pedido: SalvarRiscoPedido) => operacao<RiscoSalvo>('salvar-risco', pedido);
export const criarIniciativaDaAcaoApi = (pedido: {
  chave: string; acaoId: string; expectedVersion: number; dados: Record<string, unknown>;
}) => operacao<import('../types').Iniciativa>('criar-iniciativa', pedido);

/**
 * Grava a ordem manual dos objetivos e devolve a lista já nessa ordem.
 *
 * Manda a lista inteira: o servidor recusa com 409 se o conjunto não bater com
 * o dele (alguém criou ou excluiu no meio), e a tela relê em vez de gravar uma
 * ordem sobre uma lista que não existe mais.
 */
export async function reordenarObjetivosApi(ordem: string[]): Promise<Objetivo[]> {
  return operacao<Objetivo[]>('reordenar-objetivos', { ordem });
}

export interface PedidoReplanejar {
  chave: string;
  motivo: string;
  iniciativas: { id: string; version: number; fim_plano_atual: string }[];
  marcos: { id: string; version: number; data_plano_atual: string }[];
}

/**
 * Replanejar em lote: tudo numa transação no servidor. Versão vencida em
 * qualquer item devolve 409 e nada é gravado.
 */
export function replanejarApi(pedido: PedidoReplanejar) {
  return operacao<{ iniciativas: import('../types').Iniciativa[]; marcos: import('../types').Marco[] }>('replanejar', pedido);
}
