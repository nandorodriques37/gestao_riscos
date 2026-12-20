import { describe, expect, it } from 'vitest';
import type { EnrichedTaskRow } from './taskRows';
import { montarSemana, tituloDaSemana } from './minhaSemana';

function linha(id: string, p: Partial<EnrichedTaskRow> & { dono?: string | null; status?: string }): EnrichedTaskRow {
  return {
    idx: Number(id.replace(/\D/g, '')) || 0,
    task: { id, dono_id: p.dono === undefined ? 'eu' : p.dono, prazo: null, tarefa: id },
    normSt: p.status ?? 'A fazer',
    fila: p.fila ?? 'depois',
    atrasada: p.atrasada ?? false,
    sinais: p.sinais ?? [],
  } as unknown as EnrichedTaskRow;
}

describe('montarSemana', () => {
  it('uma linha numa seção só: o Agora vence, atrasada não "vence em 7 dias"', () => {
    const g = montarSemana([
      linha('t1', { fila: 'agora', atrasada: true, sinais: ['atrasada'] }),
      linha('t2', { atrasada: true, sinais: ['atrasada'] }),
      linha('t3', { sinais: ['vence_7d'] }),
      linha('t4', {}),
      linha('t5', { dono: 'outro', fila: 'agora' }),
      linha('t6', { fila: 'agora', status: 'Concluída' }),
    ], 'eu');
    expect(g.map(x => [x.id, x.linhas.map(r => r.task.id)])).toEqual([
      ['agora', ['t1']], ['atrasadas', ['t2']], ['vence', ['t3']],
    ]);
    expect(g[0].agora?.ocupadas).toBe(1);
  });

  it('o Agora aparece vazio; as outras seções, só com linha', () => {
    expect(montarSemana([], 'eu').map(x => x.id)).toEqual(['agora']);
    expect(tituloDaSemana(montarSemana([], 'eu')).texto).toBe('Sua semana está livre');
  });

  it('o título conta a atrasada que está no Agora', () => {
    const g = montarSemana([linha('t1', { fila: 'agora', atrasada: true, sinais: ['atrasada'] })], 'eu');
    expect(tituloDaSemana(g)).toEqual({ texto: 'Sua semana: 1 tarefa, 1 atrasada', destaque: true });
  });
});
