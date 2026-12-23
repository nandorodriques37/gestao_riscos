import { describe, expect, it } from 'vitest';
import type { EnrichedTaskRow } from './taskRows';
import { montarSemana, tituloDaSemana } from './minhaSemana';

type Linha = Partial<EnrichedTaskRow> & { dono?: string | null; status?: string; aguarda?: string; prazo?: string | null; triagem?: string };

function linha(id: string, p: Linha): EnrichedTaskRow {
  return {
    idx: Number(id.replace(/\D/g, '')) || 0,
    task: {
      id, dono_id: p.dono === undefined ? 'eu' : p.dono, prazo: p.prazo === undefined ? '2099-01-01' : p.prazo,
      tarefa: id, quem_aguarda: p.aguarda ?? '', triagem: p.triagem ?? '',
    },
    normSt: p.status ?? 'A fazer',
    fila: p.fila ?? 'depois',
    atrasada: p.atrasada ?? false,
    sinais: p.sinais ?? [],
  } as unknown as EnrichedTaskRow;
}

const texto = (t: ReturnType<typeof tituloDaSemana>) => t.antes + t.alarme + t.depois;

describe('montarSemana', () => {
  it('Aguardam de você: abertas com quem aguarda que não caíram nas outras três', () => {
    const g = montarSemana([
      linha('t1', { aguarda: 'Graziela' }),
      linha('t2', { fila: 'agora', aguarda: 'V360' }),
      linha('t3', { aguarda: 'Lis', status: 'Concluída' }),
      linha('t4', { aguarda: '  ' }),
    ], 'eu');
    expect(g.map(x => [x.id, x.linhas.map(r => r.task.id)])).toEqual([['agora', ['t2']], ['aguardam', ['t1']]]);
    expect(g[1].nome).toBe('Aguardam de você');
    expect(texto(tituloDaSemana(g))).toBe('Sua semana: 2 tarefas');
  });

  it('Sem prazo: as abertas sem data que não caíram em outra seção, fora da conta do título', () => {
    const g = montarSemana([
      linha('t1', { prazo: null }),
      linha('t2', { prazo: null, fila: 'agora' }),
      linha('t3', { prazo: null, aguarda: 'Lis' }),
      linha('t4', { prazo: null, triagem: 'rotina' }),
      linha('t5', { prazo: null, status: 'Concluída' }),
      linha('t6', { prazo: null, dono: 'outro' }),
    ], 'eu');
    expect(g.map(x => [x.id, x.linhas.map(r => r.task.id)])).toEqual([
      ['agora', ['t2']], ['aguardam', ['t3']], ['sem_prazo', ['t1']],
    ]);
    expect(g[2].nome).toBe('Sem prazo');
    // Não é da semana: fica à vista, mas não infla o título.
    expect(texto(tituloDaSemana(g))).toBe('Sua semana: 2 tarefas');
    expect(texto(tituloDaSemana(montarSemana([linha('t1', { prazo: null })], 'eu')))).toBe('Sua semana está livre');
  });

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
    expect(texto(tituloDaSemana(montarSemana([], 'eu')))).toBe('Sua semana está livre');
  });

  it('o título conta a atrasada que está no Agora', () => {
    const g = montarSemana([linha('t1', { fila: 'agora', atrasada: true, sinais: ['atrasada'] })], 'eu');
    expect(tituloDaSemana(g)).toEqual({ antes: 'Sua semana: 1 tarefa, ', alarme: '1 atrasada', depois: '' });
  });
});
