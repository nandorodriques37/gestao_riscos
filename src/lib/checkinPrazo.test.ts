import { describe, expect, it } from 'vitest';
import type { EnrichedTaskRow } from './taskRows';
import { checkinVencido, pendentesDoCheckin, prazoEmSemanas, situacaoDoPrazo } from './checkinPrazo';

function linha(id: string, p: { prazo?: string | null; atrasada?: boolean; dono?: string; status?: string; triagem?: string; fila?: string }): EnrichedTaskRow {
  return {
    idx: 0,
    task: { id, dono_id: p.dono ?? 'eu', prazo: p.prazo ?? null, triagem: p.triagem ?? '', tarefa: id },
    normSt: p.status ?? 'A fazer', fila: p.fila ?? 'proximo', atrasada: p.atrasada ?? false, sinais: [],
  } as unknown as EnrichedTaskRow;
}

describe('pendentesDoCheckin', () => {
  it('atrasadas da mais velha para a mais nova, depois as sem prazo; nada de rotina, encerrada ou de outro', () => {
    const r = pendentesDoCheckin([
      linha('sem', {}),
      linha('nova', { prazo: '2026-12-10', atrasada: true }),
      linha('velha', { prazo: '2026-10-01', atrasada: true }),
      linha('ok', { prazo: '2099-01-01' }),
      linha('rotina', { triagem: 'rotina' }),
      linha('feita', { status: 'Concluída' }),
      linha('outro', { dono: 'ele' }),
    ], 'eu');
    expect(r.map(x => x.task.id)).toEqual(['velha', 'nova', 'sem']);
  });

  it('sem prazo só se cobra no Agora e no Próximo; vencida, em qualquer fila', () => {
    const r = pendentesDoCheckin([
      linha('depois', { fila: 'depois' }),
      linha('agora', { fila: 'agora' }),
      linha('proximo', { fila: 'proximo' }),
      linha('vencida', { fila: 'depois', prazo: '2026-12-10', atrasada: true }),
    ], 'eu');
    expect(r.map(x => x.task.id).sort()).toEqual(['agora', 'proximo', 'vencida']);
    expect(r[0].task.id).toBe('vencida');
  });
});

describe('datas do check-in', () => {
  it('+1 e +2 semanas contam de hoje', () => {
    const hoje = new Date(2026, 11, 20);
    expect(prazoEmSemanas(1, hoje)).toBe('2026-12-27');
    expect(prazoEmSemanas(2, hoje)).toBe('2027-01-03');
  });

  it('diz há quanto venceu', () => {
    expect(situacaoDoPrazo(linha('a', { prazo: '2026-12-11' }), '2026-12-20')).toBe('venceu há 9 dias');
    expect(situacaoDoPrazo(linha('a', { prazo: '2026-12-19' }), '2026-12-20')).toBe('venceu ontem');
    expect(situacaoDoPrazo(linha('a', {}), '2026-12-20')).toBe('sem prazo');
  });

  it('é semanal: nunca feito ou há 7 dias pede a vez', () => {
    expect(checkinVencido(null, '2026-12-20')).toBe(true);
    expect(checkinVencido('2026-12-13', '2026-12-20')).toBe(true);
    expect(checkinVencido('2026-12-15', '2026-12-20')).toBe(false);
  });
});
