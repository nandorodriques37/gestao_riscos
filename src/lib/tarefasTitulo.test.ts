import { describe, it, expect } from 'vitest';
import type { EnrichedTaskRow } from './taskRows';
import { apoioDeTarefas, tituloDeTarefas } from './tarefasTitulo';

const BASE = { total: 181, atrasadas: 0, semDono: 0, semDonoEmRiscoCritico: 0 };

describe('tituloDeTarefas', () => {
  it('quadro vazio usa o texto fixo de reserva', () => {
    expect(tituloDeTarefas({ ...BASE, total: 0 })).toEqual({ antes: 'Tarefas e ações', alarme: '', depois: '' });
  });

  it('mitigação sem dono em risco crítico é o achado mais grave', () => {
    expect(tituloDeTarefas({ ...BASE, atrasadas: 4, semDono: 55, semDonoEmRiscoCritico: 10 }))
      .toEqual({ antes: '', alarme: '10 mitigações de risco crítico', depois: ' não têm dono' });
  });

  it('concorda no singular', () => {
    expect(tituloDeTarefas({ ...BASE, semDono: 1, semDonoEmRiscoCritico: 1 }))
      .toEqual({ antes: '', alarme: '1 mitigação de risco crítico', depois: ' não tem dono' });
  });

  it('sem risco crítico solto, o alarme é o atraso; os sem dono vêm ao lado, sem alarme', () => {
    expect(tituloDeTarefas({ ...BASE, atrasadas: 4, semDono: 55 }))
      .toEqual({ antes: '', alarme: '4 tarefas atrasadas', depois: ', 55 sem dono' });
    expect(tituloDeTarefas({ ...BASE, atrasadas: 1 }).alarme).toBe('1 tarefa atrasada');
  });

  it('sem atraso nem risco, diz que nada está atrasado e nada fica em alarme', () => {
    expect(tituloDeTarefas({ ...BASE, semDono: 3 }))
      .toEqual({ antes: 'Nenhuma tarefa atrasada, 3 sem dono', alarme: '', depois: '' });
    expect(tituloDeTarefas(BASE).antes).toBe('Nenhuma tarefa atrasada');
  });
});

function linha(p: { prazo?: string; atrasada?: boolean; dono?: string | null; status?: string; triagem?: string }): EnrichedTaskRow {
  return {
    task: { prazo: p.prazo ?? null, dono_id: p.dono === null ? null : 'x', triagem: p.triagem ?? '' },
    dono: p.dono ?? '', normSt: p.status ?? 'A fazer', atrasada: p.atrasada ?? false,
  } as unknown as EnrichedTaskRow;
}

describe('apoioDeTarefas', () => {
  const HOJE = '2026-12-22';

  it('com atraso, diz há quanto tempo venceu a mais antiga e de quem ela é', () => {
    expect(apoioDeTarefas([
      linha({ prazo: '2026-12-20', atrasada: true, dono: 'Kauan' }),
      linha({ prazo: '2026-09-01', atrasada: true, dono: 'Gabriel De Oliveira' }),
    ], HOJE)).toBe('A mais antiga venceu há 112 dias e é de Gabriel De Oliveira.');
  });

  it('uma atrasada só não é "a mais antiga"; venceu ontem; sem dono', () => {
    expect(apoioDeTarefas([linha({ prazo: '2026-12-21', atrasada: true, dono: null })], HOJE))
      .toBe('A única atrasada venceu ontem e está sem dono.');
  });

  it('sem atraso, diz a próxima que vence; encerrada e rotina não contam', () => {
    expect(apoioDeTarefas([
      linha({ prazo: '2026-12-23', status: 'Concluída', dono: 'Lis' }),
      linha({ prazo: '2026-12-22', triagem: 'rotina', dono: 'Lis' }),
      linha({ prazo: '2027-01-05', dono: 'Lis' }),
      linha({ prazo: '2026-12-25', dono: 'Kauan' }),
    ], HOJE)).toBe('A próxima vence em 3 dias e é de Kauan.');
    expect(apoioDeTarefas([linha({ prazo: HOJE, dono: 'Kauan' })], HOJE)).toBe('A próxima vence hoje e é de Kauan.');
    expect(apoioDeTarefas([linha({ prazo: '2026-12-23', dono: null })], HOJE)).toBe('A próxima vence amanhã e está sem dono.');
  });

  it('abertas sem data nenhuma, só encerradas e quadro vazio', () => {
    expect(apoioDeTarefas([linha({ dono: 'Lis' }), linha({ dono: 'Lis' })], HOJE)).toBe('2 abertas, nenhuma com prazo combinado.');
    expect(apoioDeTarefas([linha({ status: 'Concluída' })], HOJE)).toBe('Nada em aberto: tudo o que está aqui já foi encerrado.');
    expect(apoioDeTarefas([], HOJE)).toBe('O trabalho do time e as mitigações de risco, numa lista só.');
  });
});
