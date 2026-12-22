import { describe, it, expect } from 'vitest';
import type { AcaoRisco, Iniciativa, Objetivo, Pessoa, StoredRiskRecord } from '../types';
import {
  contarGrupos, FILTRO_VAZIO, linhasDeRisco, noFiltro, opcoesDoCampo, ordenarRiscos, porCriticidade,
  semCampo, temFiltro, type FiltroRiscos, type LinhaRisco,
} from './linhasDeRisco';

let seq = 0;
const risco = (r: Partial<StoredRiskRecord> = {}): StoredRiskRecord => ({
  id: `r${++seq}`, version: 1, area: '', rotina: '', categoria: '', risco: 'Um risco', resposta: 'Mitigar',
  probab: null, impact: null, acoes: '', resultado: '', esforco: null, impacto2: null,
  gravidade: null, recurso: '', responsavel: '', status: '', obs: '', situacao: '', ...r,
});
const acao = (a: Partial<AcaoRisco> = {}): AcaoRisco => ({
  id: `a${++seq}`, risco_id: null, iniciativa_id: null, descricao: 'x', dono_id: null, prazo: null,
  indicador_sucesso: '', status: 'aberta', triagem: '', version: 1, updated_at: '', ...a,
});
const iniciativa = (i: Partial<Iniciativa> = {}) => ({
  id: `i${++seq}`, nome: 'Revisar parâmetros', status: 'em_execucao', objetivo_id: null, ...i,
} as Iniciativa);
const objetivo = (o: Partial<Objetivo> = {}) => ({ id: `o${++seq}`, descricao: 'Reduzir ruptura', ...o } as Objetivo);
const pessoa = (id: string, nome: string) => ({ id, nome, ativo: true } as Pessoa);

interface Caso { riscos: StoredRiskRecord[]; acoes?: AcaoRisco[]; iniciativas?: Iniciativa[]; objetivos?: Objetivo[]; pessoas?: Pessoa[] }
const linhas = ({ riscos, acoes = [], iniciativas = [], objetivos = [], pessoas = [] }: Caso) => (
  linhasDeRisco(riscos, acoes, iniciativas, objetivos, pessoas)
);
const nomes = (ls: LinhaRisco[]) => ls.map(l => l.nome);

describe('linhasDeRisco', () => {
  it('só entra risco com descrição, e cada um leva grupo, nota e prioridade', () => {
    const [l, ...resto] = linhas({
      riscos: [risco({ risco: 'Falta de caixa', probab: 5, impact: 4, impacto2: 4, esforco: 2, gravidade: 3 }), risco({ risco: '  ' })],
    });
    expect(resto).toHaveLength(0);
    expect(l).toMatchObject({ nome: 'Falta de caixa', grupo: 'sem_tratamento', score: 20, tier: 'critico', prioridade: 5 });
  });

  it('o caminho vai da ação à iniciativa e ao objetivo; ação cancelada não conta', () => {
    const o = objetivo();
    const i = iniciativa({ objetivo_id: o.id });
    const r = risco();
    const [l] = linhas({
      riscos: [r], iniciativas: [i], objetivos: [o], pessoas: [pessoa('p1', 'Ana Lima')],
      acoes: [
        acao({ risco_id: r.id, iniciativa_id: i.id, descricao: 'Rever o alvo', dono_id: 'p1' }),
        acao({ risco_id: r.id, iniciativa_id: i.id, descricao: 'Medir a base' }),
        acao({ risco_id: r.id, descricao: 'Desistimos desta', status: 'cancelada' }),
        acao({ risco_id: 'outro' }),
      ],
    });
    expect(l.caminhos.map(c => [c.acao.descricao, c.iniciativa?.id, c.objetivo?.id, c.dono])).toEqual([
      ['Rever o alvo', i.id, o.id, 'Ana Lima'], ['Medir a base', i.id, o.id, null],
    ]);
    // Duas ações na mesma iniciativa sustentam UM objetivo.
    expect(l.objetivos.map(x => x.id)).toEqual([o.id]);
  });

  it('ação fora de iniciativa, ou em iniciativa sem objetivo, não sustenta objetivo', () => {
    const i = iniciativa();
    const r = risco();
    const [l] = linhas({ riscos: [r], iniciativas: [i], acoes: [acao({ risco_id: r.id }), acao({ risco_id: r.id, iniciativa_id: i.id })] });
    expect(l.objetivos).toEqual([]);
    expect(l.caminhos.map(c => c.iniciativa?.id ?? null)).toEqual([null, i.id]);
  });

  it('o dono é o da ação ou o do cadastro, escrito como na ficha', () => {
    const comAcao = risco({ responsavel: 'Outra pessoa' });
    const doTexto = risco({ responsavel: 'KAUAN' });
    const deFora = risco({ responsavel: 'Fornecedor X' });
    const ls = linhas({
      riscos: [comAcao, doTexto, deFora, risco()], acoes: [acao({ risco_id: comAcao.id, dono_id: 'p1' })],
      pessoas: [pessoa('p1', 'Ana Lima'), pessoa('p2', 'Kauan')],
    });
    expect(ls.map(l => l.dono)).toEqual(['Ana Lima', 'Kauan', 'Fornecedor X', null]);
  });

  it('com uma ação só dentro de iniciativa que anda, o tratamento é o estado dela', () => {
    const i = iniciativa({ status: 'em_execucao' });
    const uma = risco({ risco: 'Uma' });
    const duas = risco({ risco: 'Duas' });
    const [a, b] = linhas({
      riscos: [uma, duas], iniciativas: [i],
      acoes: [acao({ risco_id: uma.id, iniciativa_id: i.id }), acao({ risco_id: duas.id, iniciativa_id: i.id }), acao({ risco_id: duas.id })],
    });
    expect(a).toMatchObject({ grupo: 'em_tratamento', tratamento: 'iniciativa em execução', forma: 'em_andamento' });
    expect(b).toMatchObject({ grupo: 'em_tratamento', tratamento: '0 de 2 ações', forma: 'em_andamento' });
  });

  it('quem já decidiu lê a decisão, não a ação que a permitiu', () => {
    const mitigado = risco({ situacao: 'mitigado' });
    const ls = linhas({
      riscos: [mitigado, risco({ situacao: 'obsoleto' }), risco({ situacao: 'descartado' }), risco({ situacao: 'validado' })],
      acoes: [acao({ risco_id: mitigado.id, status: 'concluida' })],
    });
    expect(ls.map(l => [l.grupo, l.tratamento, l.forma])).toEqual([
      ['mitigado', 'mitigado', 'concluida'], [null, 'obsoleto', 'a_fazer'], [null, 'descartado', 'a_fazer'],
      ['sem_tratamento', 'nenhuma ação', 'atrasada'],
    ]);
  });
});

describe('porCriticidade', () => {
  it('da mais crítica para a menos; sem nota por último, empate pelo nome', () => {
    const ls = linhas({
      riscos: [
        risco({ risco: 'Sem nota' }), risco({ risco: 'Baixa', probab: 1, impact: 2 }),
        risco({ risco: 'Zebra', probab: 5, impact: 5 }), risco({ risco: 'Água', probab: 5, impact: 5 }),
      ],
    });
    expect(nomes([...ls].sort(porCriticidade))).toEqual(['Água', 'Zebra', 'Baixa', 'Sem nota']);
  });
});

describe('semCampo', () => {
  it('diz o que falta em cada risco', () => {
    const [cheio, vazio] = linhas({
      riscos: [
        risco({ probab: 1, impact: 1, responsavel: 'Ana', exposicao_rs: 0 }),
        risco({ probab: 3, resposta: ' ' }),
      ],
    });
    const faltas = ['nota', 'resposta', 'dono', 'exposicao'] as const;
    expect(faltas.map(f => semCampo(cheio, f))).toEqual([false, false, false, false]);
    expect(faltas.map(f => semCampo(vazio, f))).toEqual([true, true, true, true]);
  });
});

describe('noFiltro', () => {
  const o = objetivo({ descricao: 'Elevar o nível de serviço' });
  const i = iniciativa({ nome: 'Calibrar segurança', objetivo_id: o.id });
  const r = risco({ risco: 'Falta de caixa', area: 'S&OP', rotina: 'GESTÃO', categoria: 'Financeiro' });
  const [l] = linhas({
    riscos: [r], iniciativas: [i], objetivos: [o], pessoas: [pessoa('p1', 'João Lima')],
    acoes: [acao({ risco_id: r.id, iniciativa_id: i.id, descricao: 'Conferência diária', dono_id: 'p1' })],
  });
  const passa = (f: Partial<FiltroRiscos>, comGrupo?: boolean) => noFiltro(l, { ...FILTRO_VAZIO, ...f }, comGrupo);

  it('a busca ignora acento e caixa e olha o risco inteiro, inclusive o que foi feito', () => {
    for (const busca of ['CAIXA', 's&op', 'gestao', 'financeiro', 'joao', 'conferencia', 'seguranca', 'nivel de servico', '  caixa  ']) {
      expect([busca, passa({ busca })]).toEqual([busca, true]);
    }
    expect(passa({ busca: 'estoque' })).toBe(false);
  });

  it('estado, área, categoria e falta recortam juntos', () => {
    expect(passa({ grupo: 'em_tratamento', area: 'S&OP', categoria: 'Financeiro', falta: 'nota' })).toBe(true);
    expect(passa({ grupo: 'mitigado' })).toBe(false);
    expect(passa({ area: 'TI' })).toBe(false);
    expect(passa({ categoria: 'Operacional' })).toBe(false);
    expect(passa({ falta: 'dono' })).toBe(false);
  });

  it('sem o grupo, é a base da contagem das pílulas', () => {
    expect(passa({ grupo: 'mitigado' }, false)).toBe(true);
  });

  it('temFiltro diz se algo está recortando', () => {
    expect(temFiltro(FILTRO_VAZIO)).toBe(false);
    expect(temFiltro({ ...FILTRO_VAZIO, busca: '  ' })).toBe(false);
    expect([{ busca: 'a' }, { grupo: 'mitigado' }, { area: 'x' }, { categoria: 'x' }, { falta: 'nota' }]
      .every(f => temFiltro({ ...FILTRO_VAZIO, ...f } as FiltroRiscos))).toBe(true);
  });
});

describe('contarGrupos', () => {
  it('conta por estado e deixa os encerrados de fora', () => {
    const pronto = risco();
    expect(contarGrupos(linhas({
      riscos: [pronto, risco(), risco(), risco({ situacao: 'obsoleto' }), risco({ resposta: 'Aceitar' })],
      acoes: [acao({ risco_id: pronto.id, status: 'concluida' })],
    }))).toEqual({ pronto_fechar: 1, sem_tratamento: 2, em_tratamento: 0, mitigado: 0, aceito: 1 });
  });
});

describe('opcoesDoCampo', () => {
  it('valores sem repetir, em ordem; o escolhido continua na lista mesmo sem nenhum risco', () => {
    const ls = linhas({ riscos: [risco({ area: 'TI' }), risco({ area: 'Água' }), risco({ area: 'TI' }), risco()] });
    expect(opcoesDoCampo(ls, 'area', '')).toEqual(['Água', 'TI']);
    // Sem isto o select mostrava "Todas" com a lista filtrada por uma área que sumiu.
    expect(opcoesDoCampo(ls, 'area', 'Logística')).toEqual(['Água', 'Logística', 'TI']);
  });
});

describe('ordenarRiscos', () => {
  const o1 = objetivo({ descricao: 'Zelar pelo caixa' });
  const o2 = objetivo({ descricao: 'Atender a loja' });
  const i1 = iniciativa({ objetivo_id: o1.id });
  const i2 = iniciativa({ objetivo_id: o2.id });
  const a = risco({ risco: 'A', probab: 2, impact: 2, impacto2: 4, esforco: 1, gravidade: 1, responsavel: 'Bia' });
  const b = risco({ risco: 'B', probab: 5, impact: 5, responsavel: 'Ana' });
  const c = risco({ risco: 'C', impacto2: 2, esforco: 1, gravidade: 1 });
  const fim = risco({ risco: 'Fim', probab: 5, impact: 5, situacao: 'descartado', responsavel: 'Ana', impacto2: 9, esforco: 1, gravidade: 9 });
  const ls = linhas({
    riscos: [fim, a, b, c], iniciativas: [i1, i2], objetivos: [o1, o2],
    acoes: [acao({ risco_id: a.id, iniciativa_id: i1.id }), acao({ risco_id: c.id, iniciativa_id: i2.id }), acao({ risco_id: b.id, status: 'concluida' })],
  });
  const em = (coluna: Parameters<typeof ordenarRiscos>[1]['coluna'], dir: 'asc' | 'desc') => nomes(ordenarRiscos(ls, { coluna, dir })).join('');

  it('o vazio fica no fim nas duas direções, e quem já saiu do radar depois de todos', () => {
    expect(em('criticidade', 'desc')).toBe('BACFim');
    expect(em('criticidade', 'asc')).toBe('ABCFim');
    expect(em('prioridade', 'desc')).toBe('ACBFim');
    expect(em('prioridade', 'asc')).toBe('CABFim');
    expect(em('dono', 'asc')).toBe('BACFim');
    expect(em('dono', 'desc')).toBe('ABCFim');
    expect(em('objetivo', 'asc')).toBe('CABFim');
    expect(em('objetivo', 'desc')).toBe('ACBFim');
    expect(em('risco', 'desc')).toBe('CBAFim');
  });

  it('por tratamento segue a ordem da Fila, e o empate é a criticidade', () => {
    expect(em('tratamento', 'asc')).toBe('BACFim');
    expect(em('tratamento', 'desc')).toBe('ACBFim');
  });

  it('não mexe na lista que recebeu', () => {
    const antes = nomes(ls);
    ordenarRiscos(ls, { coluna: 'criticidade', dir: 'desc' });
    expect(nomes(ls)).toEqual(antes);
  });
});
