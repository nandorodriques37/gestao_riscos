import { describe, expect, it } from 'vitest';
import type { Iniciativa, Kr, Objetivo, Pessoa, StoredTask } from '../types';
import { linhasDePessoas } from './pessoasCarga';
import { cadeiaQuebrada, type EntradaCadeia } from './portfolioMetrics';
import { itensDoRecorte, recorteDaPessoa } from './recortes';

const objetivos = [
  { id: 'a', status: 'ativo', descricao: 'A' },
  { id: 'b', status: 'ativo', descricao: 'B' },
] as Objetivo[];
const krs = [{ id: 'k', objetivo_id: 'a' }] as Kr[];
const iniciativas = [
  { id: 'i1', objetivo_id: 'a', kr_id: 'k', status: 'em_execucao' },
  { id: 'i2', objetivo_id: 'a', kr_id: null, status: 'em_execucao' },
  { id: 'i3', objetivo_id: 'a', kr_id: null, status: 'concluida' },
] as Iniciativa[];
const dados = {
  objetivos, krs, iniciativas, marcos: [], medicoes: [], riscos: [], acoes: [], trabalho: [],
} as unknown as EntradaCadeia & { krs: Kr[] };

describe('itensDoRecorte', () => {
  it('um elo partido da cadeia traz os mesmos ids da lista do Painel', () => {
    const lacuna = cadeiaQuebrada(dados).find(l => l.chave === 'objetivo_sem_iniciativa')!;
    expect(lacuna.ids).toEqual(['b']);
    expect([...itensDoRecorte('objetivo_sem_iniciativa', dados)]).toEqual(lacuna.ids);
  });

  it('"não movem KR" traz as iniciativas que o número do Plano conta', () => {
    expect([...itensDoRecorte('iniciativa_sem_kr', dados)]).toEqual(['i2']);
  });

  it('o número da aba Pessoas traz as linhas que ele contou', () => {
    const dela = [
      { id: 'i1', dono_id: 'p1', status: 'em_execucao' }, { id: 'i2', dono_id: 'p1', status: 'pausada' },
      { id: 'i3', dono_id: 'p1', status: 'concluida' }, { id: 'i4', dono_id: 'p2', status: 'aprovada' },
    ] as Iniciativa[];
    const trabalho = [
      { id: 't1', dono_id: 'p1', status: 'A fazer' }, { id: 't2', dono_id: 'p1', status: 'Em andamento', risco_id: 'r1' },
      { id: 't3', dono_id: 'p1', status: 'Concluída' }, { id: 't4', dono_id: 'p2', status: 'A fazer' }, { id: 't5', dono_id: null, status: 'A fazer' },
    ] as StoredTask[];
    const entrada = { ...dados, iniciativas: dela, trabalho } as EntradaCadeia & { krs: Kr[] };
    const [linha] = linhasDePessoas({ pessoas: [{ id: 'p1', nome: 'Ana', dias_projeto_mes: null } as Pessoa], objetivos: [], iniciativas: dela, tarefas: trabalho, hoje: '2026-12-10' });

    const iniciativasDela = itensDoRecorte(recorteDaPessoa('iniciativas', 'p1'), entrada);
    const tarefasDela = itensDoRecorte(recorteDaPessoa('tarefas', 'p1'), entrada);
    expect([...iniciativasDela]).toEqual(['i1', 'i2']);
    expect([...tarefasDela]).toEqual(['t1', 't2']);
    expect(linha).toMatchObject({ iniciativas: iniciativasDela.size, tarefas: tarefasDela.size });
  });

  it('chave que não existe não recorta nada além do vazio', () => {
    expect(itensDoRecorte('inventada', dados).size).toBe(0);
  });
});
