import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createRecord, listRecords, type Sql } from './_db.js';
import { ensureTudo } from './_schema.js';
import { acoesRisco, objetivos, iniciativas, listPortfolio } from './_portfolioDb.js';
import { salvarRiscoCompleto, criarIniciativaDaAcao, type SalvarRiscoPedido, type CriarIniciativaPedido } from './_operacoes.js';
import { linhaVazia, paraLinhas } from '../src/lib/planoDeAcao.js';
import type { StoredTask, TaskAttachment, Iniciativa, PortfolioBundle, Nota, NotaImagem } from '../src/types.js';
import { notaImagemUrl } from '../src/lib/notaImagens.js';
import router from './_router.js';

let pg: PGlite;
let sql: Sql;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

beforeAll(async () => {
  pg = new PGlite();
  sql = async (query, params = []) => (await pg.query(query, params as unknown[])).rows as Record<string, unknown>[];
  sql.transaction = run => pg.transaction(async tx => {
    const scoped: Sql = async (query, params = []) => (await tx.query(query, params as unknown[])).rows as Record<string, unknown>[];
    return run(scoped);
  });
  await ensureTudo(sql, { semear: false });
});
afterAll(async () => { await pg.close(); });

async function request<T = Record<string, unknown>>(method: string, url: string, body?: unknown) {
  const parsed = new URL(url, 'http://local');
  const headers: Record<string, unknown> = {};
  let status = 200;
  let data: T;
  const req = { method, url, body, query: Object.fromEntries(parsed.searchParams), headers: { 'x-autor': 'Teste' } } as unknown as VercelRequest;
  const res = {
    status(code: number) { status = code; return this; },
    setHeader(key: string, value: unknown) { headers[key] = value; return this; },
    json(value: T) { data = value; return this; },
    send(value: T) { data = value; return this; },
  } as unknown as VercelResponse;
  await router(req, res, sql);
  return { status, data: data!, headers };
}

/** Ficha de dono para criar tarefa pela rota, que exige título, dono e prazo. */
async function donoDeTeste(): Promise<string> {
  const rows = await sql(`insert into pessoas (nome) values ('Dono de teste ' || gen_random_uuid()) returning id`);
  return String(rows[0].id);
}

async function fixture() {
  const risk = await createRecord(sql, { risco: 'Falha no processo', obs: 'Original' });
  const objective = await objetivos.create(sql, { descricao: 'Aumentar confiabilidade', status: 'ativo' });
  const initiative = await iniciativas.create(sql, { objetivo_id: objective.id, nome: 'Revisar controles', status: 'backlog', fonte: 'risco' });
  const action = await acoesRisco.create(sql, { risco_id: risk.id, descricao: 'Revisar rotina', status: 'aberta', triagem: 'acao' });
  const base = paraLinhas([action], []);
  const pedido: SalvarRiscoPedido = { chave: randomUUID(), riscoId: risk.id, expectedVersion: risk.version, patch: { obs: 'Revisado' }, base, atual: base };
  return { risk, objective, initiative, action, pedido };
}

describe('gravações completas em transação', () => {
  it('salva risco, pessoa e ações juntos; repetir a mesma operação não duplica nada', async () => {
    const { risk, initiative, pedido } = await fixture();
    pedido.atual = [
      { ...pedido.base[0], descricao: 'Conferir controle', iniciativa_id: initiative.id },
      { ...linhaVazia(), descricao: 'Capacitar equipe', dono: 'Pessoa criada na gravação' },
    ];
    const first = await salvarRiscoCompleto(sql, pedido, 'Teste');
    const retry = await salvarRiscoCompleto(sql, pedido, 'Teste');
    expect(retry).toEqual(first);
    expect(first.record).toMatchObject({ obs: 'Revisado', version: 2 });
    expect(first.record.acoes).toContain('Capacitar equipe');
    const portfolio = await listPortfolio(sql);
    expect(portfolio.acoes_risco.filter(a => a.risco_id === risk.id)).toHaveLength(2);
    expect(portfolio.pessoas.filter(p => p.nome === 'Pessoa criada na gravação')).toHaveLength(1);
    expect(first.plano.linhas[0].iniciativa_id).toBe(initiative.id);
    expect((await request<StoredTask[]>('GET', '/api/tasks')).data.find(t => t.id === first.plano.linhas[0].id)?.iniciativa_id).toBe(initiative.id);
    await expect(salvarRiscoCompleto(sql, { ...pedido, patch: { obs: 'Outro conteúdo' } }, 'Teste')).rejects.toMatchObject({ status: 409 });
  });

  it('desfaz inclusive exclusões, novos responsáveis e histórico se a última ação falhar', async () => {
    const { risk, action, pedido } = await fixture();
    const beforeAudit = await sql('select count(*)::int as n from auditoria');
    pedido.atual = [
      { ...linhaVazia(), descricao: 'Primeira válida', dono: 'Pessoa não deve persistir' },
      { ...linhaVazia(), descricao: 'Última inválida', iniciativa_id: randomUUID() },
    ];
    await expect(salvarRiscoCompleto(sql, pedido, 'Teste')).rejects.toThrow('Nenhuma alteração foi salva');
    expect((await listRecords(sql)).find(r => r.id === risk.id)).toMatchObject({ obs: 'Original', version: 1 });
    expect((await listPortfolio(sql)).acoes_risco.filter(a => a.risco_id === risk.id)).toEqual([action]);
    expect((await listPortfolio(sql)).pessoas.some(p => p.nome === 'Pessoa não deve persistir')).toBe(false);
    expect(await sql('select count(*)::int as n from auditoria')).toEqual(beforeAudit);
    expect(await sql('select chave from operacoes_app where chave = $1', [pedido.chave])).toEqual([]);
  });

  it('recusa uma ação alterada por outra tela e preserva o risco e a edição mais recente', async () => {
    const { risk, action, pedido } = await fixture();
    await acoesRisco.update(sql, action.id, { descricao: 'Editado no quadro' }, action.version);
    pedido.atual = [{ ...pedido.base[0], descricao: 'Rascunho antigo' }];
    const result = await request('POST', '/api/portfolio/salvar-risco', pedido);
    expect(result.status).toBe(409);
    expect((await listRecords(sql)).find(r => r.id === risk.id)?.obs).toBe('Original');
    expect((await acoesRisco.byId(sql, action.id))?.descricao).toBe('Editado no quadro');
  });

  it('recusa risco desatualizado sem criar as ações do rascunho', async () => {
    const { risk, pedido } = await fixture();
    const other = await request('PATCH', '/api/records/' + risk.id, { obs: 'Outra edição', expectedVersion: risk.version });
    expect(other.status).toBe(200);
    pedido.atual = [...pedido.base, { ...linhaVazia(), descricao: 'Não deve nascer' }];
    expect((await request('POST', '/api/portfolio/salvar-risco', pedido)).status).toBe(409);
    expect((await listPortfolio(sql)).acoes_risco.filter(a => a.risco_id === risk.id)).toHaveLength(1);
  });

  it('cria e vincula iniciativa na mesma operação; falha não deixa iniciativa órfã', async () => {
    const { objective, action } = await fixture();
    const data: CriarIniciativaPedido = { chave: randomUUID(), acaoId: action.id, expectedVersion: action.version, dados: { nome: 'Iniciativa nova', objetivo_id: randomUUID() } };
    const before = (await listPortfolio(sql)).iniciativas.length;
    await expect(criarIniciativaDaAcao(sql, data, 'Teste')).rejects.toThrow();
    expect((await listPortfolio(sql)).iniciativas).toHaveLength(before);
    expect((await acoesRisco.byId(sql, action.id))?.iniciativa_id).toBeNull();
    data.dados.objetivo_id = objective.id;
    const first = await request<Iniciativa>('POST', '/api?__route=portfolio/criar-iniciativa', data);
    const retry = await request<Iniciativa>('POST', '/api/portfolio/criar-iniciativa', data);
    expect(first.status).toBe(200);
    expect(retry.data.id).toBe(first.data.id);
    expect((await acoesRisco.byId(sql, action.id))?.iniciativa_id).toBe(first.data.id);
    expect((await listPortfolio(sql)).iniciativas).toHaveLength(before + 1);
  });

  it('mantém um único vínculo nos dois sentidos e não conta ação cancelada como cobertura', async () => {
    const { risk, initiative, action } = await fixture();
    const linked = await request('PATCH', '/api/portfolio/acoes-risco/' + action.id, { iniciativa_id: initiative.id, expectedVersion: action.version });
    expect(linked.status).toBe(200);
    let p = (await request<PortfolioBundle>('GET', '/api/portfolio')).data;
    expect(p.acoes_risco.find(a => a.id === action.id)).toMatchObject({ risco_id: risk.id, iniciativa_id: initiative.id, status: 'aberta' });
    const task = (await request<StoredTask[]>('GET', '/api/tasks')).data.find(t => t.id === action.id)!;
    expect(task.iniciativa_id).toBe(initiative.id);
    expect((await request('PATCH', '/api/tasks/' + action.id, { status: 'Cancelada', expectedVersion: task.version })).status).toBe(200);
    p = (await request<PortfolioBundle>('GET', '/api/portfolio')).data;
    expect(p.acoes_risco.find(a => a.id === action.id)?.status).toBe('cancelada');
    const history = await request<unknown[]>('GET', '/api/portfolio/auditoria?tabela=acoes_risco&registro_id=' + action.id);
    expect(JSON.stringify(history.data)).toContain('cancelada');
    expect(p.acoes_risco.find(a => a.id === action.id)?.iniciativa_id).toBe(initiative.id);
    expect((await listRecords(sql)).find(r => r.id === risk.id)?.acoes).toBe('');
  });
});

describe('linha de risco que ninguém preencheu', () => {
  const apagarSeVazia = async (id: string) => (await request<{ apagada: boolean }>('DELETE', '/api/records/' + id + '?se_vazia=1'));
  const existe = async (id: string) => (await listRecords(sql)).some(r => r.id === id);
  const nova = async (dados: Record<string, unknown> = {}) => (await request<{ id: string; version: number }>('POST', '/api/records', dados)).data;

  it('some quando continua em branco, e a trilha guarda a exclusão', async () => {
    const { id } = await nova();
    expect(await apagarSeVazia(id)).toMatchObject({ status: 200, data: { apagada: true } });
    expect(await existe(id)).toBe(false);
    const trilha = await sql('select acao from auditoria where registro_id = $1 order by em', [id]);
    expect(trilha.map(t => t.acao)).toEqual(['criou', 'excluiu']);
    // Repetir (o clique que chegou duas vezes) não é erro: já não há o que apagar.
    expect(await apagarSeVazia(id)).toMatchObject({ status: 200, data: { apagada: false } });
  });

  it('fica com qualquer campo preenchido, inclusive zero', async () => {
    for (const dados of [{ risco: 'Falha' }, { area: 'S&OP' }, { probab: 0 }, { exposicao_rs: 0 }, { obs: ' ' }, { situacao: 'aberto' }]) {
      const { id } = await nova(dados);
      expect(await apagarSeVazia(id), JSON.stringify(dados)).toMatchObject({ status: 200, data: { apagada: false } });
      expect(await existe(id)).toBe(true);
    }
  });

  it('fica se já foi salva uma vez, ainda que em branco, ou se há mitigação ligada a ela', async () => {
    const salva = await nova();
    await request('PATCH', '/api/records/' + salva.id, { risco: 'Rascunho' });
    await request('PATCH', '/api/records/' + salva.id, { risco: '' });
    expect((await apagarSeVazia(salva.id)).data.apagada).toBe(false);
    expect(await existe(salva.id)).toBe(true);

    const comPlano = await nova();
    await acoesRisco.create(sql, { risco_id: comPlano.id, descricao: '', status: 'aberta', triagem: 'acao' });
    expect((await apagarSeVazia(comPlano.id)).data.apagada).toBe(false);
    expect(await existe(comPlano.id)).toBe(true);
  });

  it('pela URL reescrita da produção vale a mesma regra', async () => {
    const vazia = await nova();
    const cheia = await nova({ risco: 'Falha' });
    expect((await request<{ apagada: boolean }>('DELETE', '/api?__route=records/' + vazia.id + '&se_vazia=1')).data.apagada).toBe(true);
    expect((await request<{ apagada: boolean }>('DELETE', '/api?__route=records/' + cheia.id + '&se_vazia=1')).data.apagada).toBe(false);
    expect(await existe(cheia.id)).toBe(true);
  });
});

describe('criação de tarefa pela rota', () => {
  it('exige título, dono e prazo (422 com o código de cada um), e cria com os três', async () => {
    const dono = await donoDeTeste();
    const semTitulo = await request<{ code: string }>('POST', '/api/tasks', { dono_id: dono, prazo: '2099-01-01' });
    expect(semTitulo).toMatchObject({ status: 422, data: { code: 'sem_titulo' } });
    const semDono = await request<{ code: string }>('POST', '/api/tasks', { tarefa: 'X', prazo: '2099-01-01' });
    expect(semDono).toMatchObject({ status: 422, data: { code: 'sem_dono' } });
    const semPrazo = await request<{ code: string }>('POST', '/api/tasks', { tarefa: 'X', dono_id: dono });
    expect(semPrazo).toMatchObject({ status: 422, data: { code: 'sem_prazo' } });
    const ok = await request<StoredTask>('POST', '/api/tasks', { tarefa: 'X', dono_id: dono, prazo: '2099-01-01' });
    expect(ok.status).toBe(201);
  });
});

describe('roteador que serve desenvolvimento e produção', () => {
  it('preserva métodos, erro 404/405 e valida URL malformada em qualquer profundidade', async () => {
    expect((await request('GET', '/api/health')).status).toBe(200);
    expect((await request('POST', '/api/health')).status).toBe(405);
    expect((await request('GET', '/api/portfolio/desconhecida')).status).toBe(404);
    expect((await request('GET', '/api/tasks/x/anexos/y/extra')).status).toBe(404);
    expect((await request('GET', '/api/tasks/%ZZ')).status).toBe(400);
    expect((await request('GET', '/api/restore')).headers.Allow).toBe('POST');
    const response = await request<StoredTask>('POST', '/api?__route=tasks', { tarefa: 'Criada via rewrite', dono_id: await donoDeTeste(), prazo: '2099-01-01' });
    expect(response.status).toBe(201);
    expect((await request('GET', '/api/tasks/' + response.data.id)).status).toBe(405);
    expect((await request('DELETE', '/api/tasks/' + response.data.id)).status).toBe(200);
  });

  it('serve anexos binários, backup com bytes e exclusão pela URL profunda reescrita', async () => {
    const task = (await request<StoredTask>('POST', '/api/tasks', { tarefa: 'Anexos', dono_id: await donoDeTeste(), prazo: '2099-01-01' })).data;
    const created = await request<TaskAttachment>('POST', '/api/tasks/' + task.id + '/anexos', { nome: 'imagem.png', mime: 'image/png', dados: PNG });
    expect(created.status).toBe(201);
    const url = '/api?__route=tasks/' + task.id + '/anexos/' + created.data.id;
    const image = await request<Buffer>('GET', url);
    expect(image.status).toBe(200);
    expect(image.data.toString('base64')).toBe(PNG);
    expect(image.headers['Content-Type']).toBe('image/png');
    expect(image.headers['Cache-Control']).toContain('immutable');
    const backup = await request('GET', '/api?__route=portfolio/backup&anexos=1');
    expect(backup.status).toBe(200);
    expect(JSON.stringify(backup.data)).toContain(PNG);
    expect((await request('DELETE', url)).status).toBe(200);
    expect((await request('GET', url)).status).toBe(404);
    expect((await request('POST', '/api/restore')).status).toBe(409);
  });

  it('serve páginas pela rota do portfólio e as imagens delas pela rota própria', async () => {
    const doc = (...content: unknown[]) => JSON.stringify({ type: 'doc', content });
    const criada = await request<Nota>('POST', '/api/portfolio/notas', { titulo: 'Triagem', conteudo: doc(), autor: 'Teste' });
    expect(criada.status).toBe(201);
    const nota = criada.data;

    const subida = await request<NotaImagem>('POST', '/api?__route=notas/' + nota.id + '/imagens', { nome: 'print.png', mime: 'image/png', dados: PNG });
    expect(subida.status).toBe(201);
    expect(subida.data).not.toHaveProperty('dados');
    const src = notaImagemUrl(nota.id, subida.data.id);

    const bytes = await request<Buffer>('GET', '/api?__route=' + src.slice('/api/'.length));
    expect(bytes.status).toBe(200);
    expect(bytes.data.toString('base64')).toBe(PNG);
    expect(bytes.headers['Content-Type']).toBe('image/png');
    expect(bytes.headers['Cache-Control']).toContain('immutable');
    expect(bytes.headers['X-Content-Type-Options']).toBe('nosniff');

    const outra = (await request<Nota>('POST', '/api/portfolio/notas', { titulo: 'Outra' })).data;
    expect((await request('GET', notaImagemUrl(outra.id, subida.data.id))).status).toBe(404);
    expect((await request('GET', src + '/extra')).status).toBe(404);
    expect((await request('GET', '/api/notas/x/imagens/y')).status).toBe(404);
    expect((await request('POST', '/api/notas/' + outra.id + '/imagens', { mime: 'image/avif', dados: PNG })).status).toBe(400);
    expect((await request('POST', '/api/notas/11111111-2222-4333-8444-555555555555/imagens', { mime: 'image/png', dados: PNG })).status).toBe(404);
    expect((await request('POST', '/api/notas/' + nota.id + '/imagens', '{quebrado')).status).toBe(400);
    const listar = await request('GET', '/api/notas/' + nota.id + '/imagens');
    expect([listar.status, listar.headers.Allow]).toEqual([405, 'POST']);
    const apagar = await request('DELETE', src);
    expect([apagar.status, apagar.headers.Allow]).toEqual([405, 'GET']);
    expect((await request('POST', '/api/notas/' + nota.id + '/imagens?imagemId=' + subida.data.id, { mime: 'image/png', dados: PNG })).status).toBe(201);

    const comImagem = doc({ type: 'image', attrs: { src, alt: 'print.png' } });
    const salva = await request<Nota>('PATCH', '/api/portfolio/notas/' + nota.id, { conteudo: comImagem, editado_por: 'Teste', expectedVersion: nota.version });
    expect(salva.status).toBe(200);
    const remota = doc({ type: 'image', attrs: { src: 'https://exemplo.com/a.png' } });
    expect((await request('PATCH', '/api/portfolio/notas/' + nota.id, { conteudo: remota })).status).toBe(400);
    expect((await request('PATCH', '/api/portfolio/notas/' + outra.id, { conteudo: comImagem })).status).toBe(400);
    const atrasada = await request<Nota>('PATCH', '/api/portfolio/notas/' + nota.id, { titulo: 'Velha', expectedVersion: nota.version });
    expect(atrasada.status).toBe(409);
    expect(atrasada.data.conteudo).toBe(comImagem);

    const semBytes = await request<{ notas: Nota[]; nota_imagens: Record<string, unknown>[] }>('GET', '/api/portfolio/backup');
    expect(semBytes.data.notas.some(n => n.id === nota.id)).toBe(true);
    expect(semBytes.data.nota_imagens.find(i => i.id === subida.data.id)).not.toHaveProperty('dados');
    const comBytes = await request<{ nota_imagens: Record<string, unknown>[] }>('GET', '/api/portfolio/backup?anexos=1');
    expect(comBytes.data.nota_imagens.find(i => i.id === subida.data.id)?.dados).toBe(PNG);

    expect((await request('DELETE', '/api/portfolio/notas/' + nota.id)).status).toBe(200);
    expect((await request('GET', src)).status).toBe(404);
    const trilha = await request<{ acao: string; rotulo: string }[]>('GET', '/api/portfolio/auditoria?tabela=notas&registro_id=' + nota.id);
    expect(trilha.data.map(l => [l.acao, l.rotulo])).toEqual(expect.arrayContaining([['criou', 'Triagem'], ['excluiu', 'Triagem']]));
  });

  it('reenvia criação comum com a mesma chave sem duplicar', async () => {
    const body = { __chave: randomUUID(), nome: 'Pessoa idempotente', ativo: true };
    const one = await request('POST', '/api/portfolio/pessoas', body);
    const two = await request('POST', '/api/portfolio/pessoas', body);
    expect(one.status).toBe(201);
    expect(two.data.id).toBe(one.data.id);
    expect((await request('DELETE', '/api/portfolio/pessoas/' + one.data.id)).status).toBe(200);
  });
});
