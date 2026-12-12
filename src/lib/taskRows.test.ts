import { describe, it, expect } from 'vitest';
import type { Iniciativa, Pessoa, StoredRiskRecord, StoredTask } from '../types';
import { buildTaskRows, diasAteVencer, diasDeAtraso } from './taskRows';

function tarefa(p: Partial<StoredTask> = {}): StoredTask {
  return {
    id: 't1', tipo: '', tarefa: 'Fazer algo', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [],
    ...p,
  };
}

const RISCO = {
  id: 'r1', risco: 'Ruptura de estoque', probab: 4, impact: 4,
} as unknown as StoredRiskRecord;

const CTX = {
  riscos: [RISCO],
  iniciativas: [{ id: 'i1', nome: 'Projeto Pysha' } as unknown as Iniciativa],
  pessoas: [{ id: 'p1', nome: 'João Fernando' } as unknown as Pessoa],
  hoje: '2026-08-23',
};

describe('vínculo — de onde a linha veio', () => {
  it('tarefa livre não tem vínculo, e não ganha selo de "livre"', () => {
    const [row] = buildTaskRows([tarefa()], CTX);
    expect(row.vinculo).toBeNull();
  });

  it('mitigação carrega o risco, a criticidade dele e a iniciativa que a executa', () => {
    const [row] = buildTaskRows([tarefa({ risco_id: 'r1', iniciativa_id: 'i1' })], CTX);
    expect(row.vinculo).toEqual({
      riscoId: 'r1',
      risco: 'Ruptura de estoque',
      // 4 × 4 = 16, acima de 14 → crítico.
      tier: 'critico',
      iniciativa: 'Projeto Pysha',
      iniciativaId: 'i1',
      rotina: false,
      orfa: false,
    });
  });

  it('risco excluído deixa a linha órfã, e ela diz isso em vez de sumir', () => {
    // `risco_id` é `set null`: a mitigação sobrevive à exclusão do risco. Aqui
    // o id ainda aponta para um registro que o contexto não conhece.
    const [row] = buildTaskRows([tarefa({ risco_id: 'apagado' })], CTX);
    expect(row.vinculo?.risco).toBe('');
    expect(row.vinculo?.orfa).toBe(true);
    expect(row.vinculo?.tier).toBe('null');
  });

  it('enquanto os riscos não chegam, a linha não se declara órfã', () => {
    // O quadro pinta antes do fetch dos riscos. Sem esta distinção, as 50
    // mitigações anunciam "risco excluído" a cada carregamento da aba.
    const [row] = buildTaskRows([tarefa({ risco_id: 'r1' })], { ...CTX, riscos: [] });
    expect(row.vinculo?.risco).toBe('');
    expect(row.vinculo?.orfa).toBe(false);
  });
});

describe('dono — um nome, duas origens', () => {
  it('usa a pessoa vinculada', () => {
    const [row] = buildTaskRows([tarefa({ dono_id: 'p1' })], CTX);
    expect(row.dono).toBe('João Fernando');
  });

  it('a pessoa ganha do texto congelado — ele é de antes da conversão', () => {
    const [row] = buildTaskRows(
      [tarefa({ dono_id: 'p1', responsavel: 'Nome antigo' })], CTX,
    );
    expect(row.dono).toBe('João Fernando');
  });

  it('cai no texto enquanto a linha não foi convertida', () => {
    const [row] = buildTaskRows([tarefa({ responsavel: 'Kauan' })], CTX);
    expect(row.dono).toBe('Kauan');
  });

  it('fica vazio quando não há nem um nem outro', () => {
    const [row] = buildTaskRows([tarefa()], CTX);
    expect(row.dono).toBe('');
  });
});

describe('atraso', () => {
  it('prazo vencido com trabalho aberto atrasa', () => {
    const [row] = buildTaskRows([tarefa({ prazo: '2026-08-01' })], CTX);
    expect(row.atrasada).toBe(true);
  });

  it('prazo de hoje ainda não atrasou', () => {
    const [row] = buildTaskRows([tarefa({ prazo: '2026-08-23' })], CTX);
    expect(row.atrasada).toBe(false);
  });

  it('concluída e cancelada não atrasam — o prazo já não cobra nada', () => {
    for (const status of ['Concluída', 'Cancelada']) {
      const [row] = buildTaskRows([tarefa({ prazo: '2026-01-01', status })], CTX);
      expect(row.atrasada).toBe(false);
    }
  });

  it('rotina nunca atrasa: controle contínuo não tem data para vencer', () => {
    const [row] = buildTaskRows(
      [tarefa({ risco_id: 'r1', triagem: 'rotina', prazo: '2026-01-01' })], CTX,
    );
    expect(row.vinculo?.rotina).toBe(true);
    expect(row.atrasada).toBe(false);
  });

  it('conta os dias, para o rótulo dizer o tamanho do atraso', () => {
    expect(diasDeAtraso('2026-08-01', '2026-08-23')).toBe(22);
    expect(diasDeAtraso('2026-08-30', '2026-08-23')).toBe(0);
  });
});

describe('fila e sinais — o que substituiu a nota GUT', () => {
  it('traz a fila da tarefa; valor desconhecido no banco cai em "depois"', () => {
    const rows = buildTaskRows([
      tarefa({ id: 'a', fila: 'agora' }),
      tarefa({ id: 'b', fila: 'proximo' }),
      tarefa({ id: 'c', fila: 'lixo' as never }),
    ], CTX);
    expect(rows.map(r => r.fila)).toEqual(['agora', 'proximo', 'depois']);
  });

  it('tarefa sem nada de especial não tem sinal', () => {
    const [row] = buildTaskRows([tarefa({ prazo: '2026-12-31' })], CTX);
    expect(row.sinais).toEqual([]);
    expect(row.venceEmDias).toBeNull();
  });

  it('atrasada: prazo vencido e trabalho aberto', () => {
    const [row] = buildTaskRows([tarefa({ prazo: '2026-08-01' })], CTX);
    expect(row.sinais).toEqual(['atrasada']);
    expect(row.atrasada).toBe(true);
  });

  it('vence em até 7 dias, com os dias que faltam', () => {
    const [hoje, dia7, dia8] = buildTaskRows([
      tarefa({ id: 'a', prazo: '2026-08-23' }),
      tarefa({ id: 'b', prazo: '2026-08-30' }),
      tarefa({ id: 'c', prazo: '2026-08-31' }),
    ], CTX);
    expect(hoje.sinais).toEqual(['vence_7d']);
    expect(hoje.venceEmDias).toBe(0);
    expect(dia7.venceEmDias).toBe(7);
    expect(dia8.sinais).toEqual([]);
  });

  it('mitigação de risco crítico leva o sinal, vinda do contexto (P × I acima de 14)', () => {
    // RISCO: 4 × 4 = 16.
    const [row] = buildTaskRows([tarefa({ risco_id: 'r1' })], CTX);
    expect(row.sinais).toEqual(['risco_critico']);
  });

  it('risco que não é crítico, ou que sumiu, não dá sinal', () => {
    const ctx = { ...CTX, riscos: [{ ...RISCO, probab: 2, impact: 2 } as unknown as StoredRiskRecord] };
    expect(buildTaskRows([tarefa({ risco_id: 'r1' })], ctx)[0].sinais).toEqual([]);
    expect(buildTaskRows([tarefa({ risco_id: 'apagado' })], CTX)[0].sinais).toEqual([]);
  });

  it('os sinais se somam: atrasada e risco crítico', () => {
    const [row] = buildTaskRows([tarefa({ risco_id: 'r1', prazo: '2026-08-01' })], CTX);
    expect(row.sinais).toEqual(['atrasada', 'risco_critico']);
  });

  it('concluída e rotina não carregam sinal de prazo', () => {
    const rows = buildTaskRows([
      tarefa({ id: 'a', status: 'Concluída', prazo: '2026-08-01' }),
      tarefa({ id: 'b', risco_id: 'r1', triagem: 'rotina', prazo: '2026-08-01' }),
    ], CTX);
    expect(rows[0].sinais).toEqual([]);
    expect(rows[1].sinais).toEqual(['risco_critico']);
  });

  it('conta os dias até o prazo', () => {
    expect(diasAteVencer('2026-08-26', '2026-08-23')).toBe(3);
    expect(diasAteVencer('2026-08-20', '2026-08-23')).toBe(-3);
  });
});

describe('sem contexto', () => {
  it('não quebra quando riscos e pessoas ainda não carregaram', () => {
    // O quadro pinta antes de o portfólio chegar: uma linha vinculada precisa
    // renderizar mesmo sem saber ainda o nome do risco.
    const [row] = buildTaskRows([tarefa({ risco_id: 'r1', dono_id: 'p1' })]);
    expect(row.vinculo?.riscoId).toBe('r1');
    expect(row.vinculo?.risco).toBe('');
    expect(row.vinculo?.orfa).toBe(false);
    expect(row.dono).toBe('');
  });
});
