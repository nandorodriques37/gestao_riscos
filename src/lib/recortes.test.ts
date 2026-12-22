import { describe, expect, it } from 'vitest';
import type { Iniciativa, Kr, Objetivo } from '../types';
import { cadeiaQuebrada, type EntradaCadeia } from './portfolioMetrics';
import { itensDoRecorte } from './recortes';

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

  it('chave que não existe não recorta nada além do vazio', () => {
    expect(itensDoRecorte('inventada', dados).size).toBe(0);
  });
});
