import { describe, expect, it } from 'vitest';
import { faltamDadosDoPainel, faltamDadosDasIniciativas, faltamDadosDaPriorizacao } from './faltamDados';
import type { Iniciativa, Marco, Objetivo, Pessoa } from '../types';

const base = { version: 1, updated_at: '' };
const ini = (o: Partial<Iniciativa>): Iniciativa => ({ ...base, id: 'i', objetivo_id: 'o', nome: 'x', descricao: '', vetor: '', fonte: '', dono_id: null, recurso: '', esforco: null, impacto2: null, gravidade: null, esforco_dias: null, impacto_rs: null, confianca_impacto: '', inicio: null, fim_plano_original: null, fim_plano_atual: null, fim_real: null, status: 'em_execucao', resultado: '', obs: '', ...o } as Iniciativa);
const marco = (o: Partial<Marco>): Marco => ({ ...base, id: 'm', iniciativa_id: 'i', nome: 'm', criterio_aceite: '', data_plano_original: null, data_plano_atual: null, data_real: null, status: 'previsto', motivo_replanejamento: '', obs: '', ...o } as Marco);
const pessoa = (o: Partial<Pessoa>): Pessoa => ({ ...base, id: 'p', nome: 'a', papel: '', area: '', dias_projeto_mes: null, ativo: true, ...o } as Pessoa);
const obj = (o: Partial<Objetivo>): Objetivo => ({ ...base, id: 'o', horizonte: '', descricao: 'd', indicador: '', unidade: '', baseline: null, meta: null, prazo: null, dono_id: null, status: 'ativo', ...o } as Objetivo);

describe('faltamDadosDoPainel', () => {
  it('conta o que já tem o campo, sem transformar a falta em zero silencioso', () => {
    const itens = faltamDadosDoPainel({
      objetivos: [obj({ id: 'o1', indicador: 'Ruptura' }), obj({ id: 'o2' })],
      krs: [],
      medicoes: [],
      iniciativas: [ini({ id: 'a', impacto_rs: 10 }), ini({ id: 'b' }), ini({ id: 'c', status: 'concluida' })],
      marcos: [marco({ id: '1', data_plano_atual: '2026-01-01' }), marco({ id: '2' }), marco({ id: '3', status: 'cancelado' })],
      pessoas: [pessoa({ id: 'p1', dias_projeto_mes: 10 }), pessoa({ id: 'p2' }), pessoa({ id: 'p3', ativo: false })],
      riscos: [
        { risco: 'a', probab: 3, impact: 3, exposicao_rs: 5, situacao: '' },
        { risco: 'b', probab: null, impact: 2, exposicao_rs: null, situacao: '' },
        { risco: '  ', probab: null, impact: null, exposicao_rs: null, situacao: '' },
      ] as never,
    });
    const por = Object.fromEntries(itens.map(i => [i.chave, `${i.feitos}/${i.total}`]));
    // A linha em branco não é risco: exposição e P × I contam sobre a mesma base.
    expect(por).toEqual({
      marco_data: '1/2', impacto_valor: '1/2', exposicao_valor: '1/2',
      medicao_indicador: '0/2', capacidade_pessoa: '1/2', risco_pxi: '1/2',
    });
    // O Plano conta ativas E concluídas; aqui só as ativas, e o rótulo diz isso.
    expect(itens.find(i => i.chave === 'impacto_valor')?.rotulo).toBe('Valor de impacto das ativas');
    // A Fila conta todos os mapeados; aqui só os abertos, e o rótulo diz isso.
    expect(itens.find(i => i.chave === 'exposicao_valor')?.rotulo).toBe('Exposição em R$ dos abertos');
  });
});

describe('faltamDadosDasIniciativas', () => {
  it('lê só as iniciativas ativas', () => {
    const itens = faltamDadosDasIniciativas({
      iniciativas: [ini({ id: 'a', esforco_dias: 3 }), ini({ id: 'b', status: 'cancelada' })],
      marcos: [],
    });
    expect(itens.find(i => i.chave === 'iniciativa_esforco')).toMatchObject({ feitos: 1, total: 1 });
  });
});

// A tela dizia "3 de 90 marcos com data" com os 90 datados: 87 só tinham a data
// original, que é a que o resto do app usa quando ninguém replanejou.
it('marco nunca replanejado tem data: vale a original', () => {
  const marcos = [
    marco({ id: '1', data_plano_original: '2026-01-01' }),
    marco({ id: '2', data_plano_atual: '2026-01-01' }),
    marco({ id: '3' }),
  ];
  const doPainel = faltamDadosDoPainel({
    objetivos: [], krs: [], medicoes: [], iniciativas: [], marcos, pessoas: [], riscos: [],
  });
  const dasIniciativas = faltamDadosDasIniciativas({ iniciativas: [], marcos });
  for (const itens of [doPainel, dasIniciativas]) {
    expect(itens.find(i => i.chave === 'marco_data')).toMatchObject({ feitos: 2, total: 3 });
  }
});

describe('faltamDadosDaPriorizacao', () => {
  it('conta esforço e impacto das iniciativas vivas e guarda quem falta', () => {
    const inis = [
      { id: 'a', status: 'em_execucao', esforco: 2, impacto2: 4 },
      { id: 'b', status: 'aprovada', esforco: null, impacto2: 3 },
      { id: 'c', status: 'cancelada', esforco: null, impacto2: null },
    ] as unknown as Iniciativa[];
    const [esf, imp] = faltamDadosDaPriorizacao(inis);
    expect(esf).toMatchObject({ feitos: 1, total: 2, ids: ['b'] });
    expect(imp).toMatchObject({ feitos: 2, total: 2, ids: [] });
  });
});
