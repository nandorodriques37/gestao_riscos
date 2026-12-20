// Replanejar em lote: novo fim para várias iniciativas e nova data para os
// marcos delas, com UM motivo, numa transação só.
//
// É uma operação composta pela mesma razão do risco + plano: metade gravada
// é pior que nada. Se a terceira iniciativa mudou enquanto alguém montava a
// grade, as duas primeiras não podem ficar replanejadas sozinhas — a tela
// diria "replanejado" para um lote que ninguém confirmou inteiro.
//
// O plano original fica guardado: quando a data original ainda está vazia,
// ela recebe a data que vigorava antes da mudança. É contra ela que o atraso
// continua sendo medido.
import type { Sql } from './_db.js';
import { ErroOperacao, executarUmaVez } from './_operacoes.js';
import { iniciativas, marcos, validarEntidade } from './_portfolioDb.js';
import { registrarAlteracao } from './_auditoria.js';
import type { Iniciativa, Marco } from '../src/types.js';

export interface PedidoReplanejar {
  chave: string;
  motivo: string;
  iniciativas: { id: string; version: number; fim_plano_atual: string }[];
  marcos: { id: string; version: number; data_plano_atual: string }[];
}

export interface ResultadoReplanejar {
  iniciativas: Iniciativa[];
  marcos: Marco[];
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

function lerItens<C extends string>(lista: unknown, campo: C, nome: string): { id: string; version: number; data: string }[] {
  if (lista == null) return [];
  if (!Array.isArray(lista)) throw new ErroOperacao(`Informe ${nome} como uma lista.`);
  const ids = new Set<string>();
  return lista.map(item => {
    const r = (item ?? {}) as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    const data = typeof r[campo] === 'string' ? String(r[campo]) : '';
    if (!id || !Number.isInteger(r.version)) throw new ErroOperacao(`Cada item de ${nome} precisa de id e versão.`);
    if (!DATA.test(data)) throw new ErroOperacao(`Informe a nova data de cada item de ${nome}.`);
    if (ids.has(id)) throw new ErroOperacao(`${nome[0].toUpperCase()}${nome.slice(1)} repete um item.`);
    ids.add(id);
    return { id, version: Number(r.version), data };
  });
}

export async function replanejarEmLote(sql: Sql, pedido: unknown, autor: string): Promise<ResultadoReplanejar> {
  const p = (pedido ?? {}) as Record<string, unknown>;
  const motivo = typeof p.motivo === 'string' ? p.motivo.trim() : '';
  if (!motivo) throw new ErroOperacao('Replanejar exige o motivo.');
  const listaIni = lerItens(p.iniciativas, 'fim_plano_atual', 'iniciativas');
  const listaMarcos = lerItens(p.marcos, 'data_plano_atual', 'marcos');
  if (listaIni.length + listaMarcos.length === 0) throw new ErroOperacao('Nada para replanejar.');

  const normalizado = { tipo: 'replanejar', motivo, iniciativas: listaIni, marcos: listaMarcos };
  return executarUmaVez(sql, String(p.chave ?? ''), normalizado, async tx => {
    const conflito = (o: string) => new ErroOperacao(`${o} mudou enquanto você replanejava. Nada foi salvo; revise a versão atual.`, 409);
    const saida: ResultadoReplanejar = { iniciativas: [], marcos: [] };

    // Ordem fixa por id: dois lotes que se cruzam travam na mesma sequência.
    for (const item of [...listaIni].sort((a, b) => a.id.localeCompare(b.id))) {
      await tx('select id from iniciativas where id = $1 for update', [item.id]);
      const antes = await iniciativas.byId(tx, item.id);
      if (!antes) throw new ErroOperacao('Uma das iniciativas não existe mais. Nada foi salvo.', 404);
      if (antes.version !== item.version) throw conflito(`"${antes.nome || 'Iniciativa'}"`);
      const patch: Record<string, unknown> = { fim_plano_atual: item.data, motivo_replanejamento: motivo };
      const vigente = antes.fim_plano_atual ?? antes.fim_plano_original;
      if (!antes.fim_plano_original && vigente) patch.fim_plano_original = vigente;
      const erro = await validarEntidade(tx, 'iniciativas', patch, antes);
      if (erro) throw new ErroOperacao(`"${antes.nome || 'Iniciativa'}": ${erro} Nada foi salvo.`);
      const r = await iniciativas.update(tx, item.id, patch, item.version);
      if (r.status !== 'ok') throw conflito(`"${antes.nome || 'Iniciativa'}"`);
      await registrarAlteracao(tx, 'iniciativas', antes, patch, autor);
      saida.iniciativas.push(r.item);
    }

    for (const item of [...listaMarcos].sort((a, b) => a.id.localeCompare(b.id))) {
      await tx('select id from marcos where id = $1 for update', [item.id]);
      const antes = await marcos.byId(tx, item.id);
      if (!antes) throw new ErroOperacao('Um dos marcos não existe mais. Nada foi salvo.', 404);
      if (antes.version !== item.version) throw conflito(`O marco "${antes.nome || 'sem nome'}"`);
      if (antes.status === 'entregue' || antes.status === 'cancelado') {
        throw new ErroOperacao(`O marco "${antes.nome || 'sem nome'}" já foi ${antes.status}: não há data a replanejar. Nada foi salvo.`);
      }
      const patch: Record<string, unknown> = { data_plano_atual: item.data, motivo_replanejamento: motivo };
      if (!antes.data_plano_original && antes.data_plano_atual) patch.data_plano_original = antes.data_plano_atual;
      const erro = await validarEntidade(tx, 'marcos', patch, antes);
      if (erro) throw new ErroOperacao(`O marco "${antes.nome || 'sem nome'}": ${erro} Nada foi salvo.`);
      const r = await marcos.update(tx, item.id, patch, item.version);
      if (r.status !== 'ok') throw conflito(`O marco "${antes.nome || 'sem nome'}"`);
      await registrarAlteracao(tx, 'marcos', antes, patch, autor);
      saida.marcos.push(r.item);
    }
    return saida;
  });
}
