import { describe, it, expect } from 'vitest';
import type { Iniciativa, Kr, Medicao, Objetivo } from '../types';
import {
  leiturasPorKr, ritmoDoKr, contarConfianca, ritmosDoPlano, revisaoDoPlano, pinosPorTipo, faltamNoKr,
  iniciativasSemKr,
  type PinoRevisao,
} from './planoKr';

let n = 0;
const id = () => `id-${++n}`;
const base = { version: 1, updated_at: '2026-01-01T00:00:00.000Z' };

const objetivo = (o: Partial<Objetivo> = {}): Objetivo => ({
  id: id(), horizonte: '3-12m', descricao: 'Objetivo', indicador: '', unidade: '', baseline: null, meta: null,
  prazo: null, dono_id: 'p1', status: 'ativo', ...base, ...o,
});
const kr = (k: Partial<Kr> = {}): Kr => ({
  id: id(), objetivo_id: null, titulo: 'KR', descricao: '', fonte: '', unidade: '', baseline: 0, meta: 100,
  inicio: '2026-01-01', prazo: '2026-12-31', ...base, ...k,
});
const medicao = (m: Partial<Medicao> = {}): Medicao => ({
  id: id(), objetivo_id: null, kr_id: null, data: '2026-01-01', valor: 0, obs: '', ...base, ...m,
});
const iniciativa = (i: Partial<Iniciativa> = {}): Iniciativa => ({
  id: id(), objetivo_id: null, kr_id: null, nome: 'I', descricao: '', vetor: '', fonte: '', dono_id: null,
  recurso: '', esforco: null, impacto2: null, gravidade: null, esforco_dias: null, impacto_rs: null,
  confianca_impacto: '', inicio: null, fim_plano_original: null, fim_plano_atual: null, fim_real: null, motivo_replanejamento: '',
  status: 'em_execucao', resultado: '', obs: '', ...base, ...i,
});

describe('leiturasPorKr', () => {
  it('leitura com kr_id vai para o KR; sem kr_id, para o primeiro KR do objetivo', () => {
    const o = 'o1';
    const k1 = kr({ objetivo_id: o }), k2 = kr({ objetivo_id: o });
    const series = leiturasPorKr([k1, k2], [
      medicao({ objetivo_id: o, kr_id: k2.id, data: '2026-02-01', valor: 5 }),
      medicao({ objetivo_id: o, kr_id: null, data: '2026-03-01', valor: 7 }),
      medicao({ objetivo_id: o, kr_id: null, data: '2026-01-01', valor: 6 }),
    ]);
    expect(series.get(k1.id)).toEqual([{ data: '2026-01-01', valor: 6 }, { data: '2026-03-01', valor: 7 }]);
    expect(series.get(k2.id)).toEqual([{ data: '2026-02-01', valor: 5 }]);
  });

  it('descarta leitura sem data/valor e a de KR que não existe mais', () => {
    const k = kr({ objetivo_id: 'o1' });
    const s = leiturasPorKr([k], [
      medicao({ objetivo_id: 'o1', data: null }),
      medicao({ objetivo_id: 'o1', valor: null }),
      medicao({ objetivo_id: 'o1', kr_id: 'sumiu' }),
    ]);
    expect(s.get(k.id)).toEqual([]);
  });
});

describe('ritmoDoKr', () => {
  it('o exemplo do canvas: Ciclo 44 → 41 até 31/12, leitura de 44 em 26/09 → Em risco, esperado 41,3', () => {
    const r = ritmoDoKr(
      { titulo: 'Dias de ciclo', baseline: 44, meta: 41, inicio: '2026-09-26', prazo: '2026-12-31' },
      [{ data: '2026-09-26', valor: 44 }],
      '2026-12-20',
    );
    expect(r.confianca).toBe('risco');
    expect(r.direcao).toBe('descer');
    expect(r.pct).toBe(0);
    expect(r.valorEsperado).toBeCloseTo(41.34, 2);
    expect(Math.round(r.esperado! * 100)).toBe(89);
    expect(r.leituraVencida).toBe(true);
    expect(r.diasSemLeitura).toBe(85);
  });

  const regua = { titulo: 'X', baseline: 0, meta: 100, inicio: '2026-01-01', prazo: '2026-12-31' };
  // 2026-07-02 = 182 de 364 dias → esperado 50%.
  const hoje = '2026-07-02';

  it('andou o esperado ou mais → No ritmo', () => {
    expect(ritmoDoKr(regua, [{ data: hoje, valor: 50 }], hoje).confianca).toBe('ritmo');
    expect(ritmoDoKr(regua, [{ data: hoje, valor: 80 }], hoje).confianca).toBe('ritmo');
  });

  it('até 15 pontos atrás → Atenção; mais que isso → Em risco', () => {
    expect(ritmoDoKr(regua, [{ data: hoje, valor: 35 }], hoje).confianca).toBe('atencao');
    expect(ritmoDoKr(regua, [{ data: hoje, valor: 34 }], hoje).confianca).toBe('risco');
  });

  it('meta atingida é No ritmo mesmo depois do prazo', () => {
    expect(ritmoDoKr(regua, [{ data: '2027-01-10', valor: 120 }], '2027-02-01').confianca).toBe('ritmo');
  });

  it('prazo vencido: a trilha pede 100%, e a mesma régua de pontos decide', () => {
    expect(ritmoDoKr(regua, [{ data: '2027-01-10', valor: 90 }], '2027-02-01').confianca).toBe('atencao');
    expect(ritmoDoKr(regua, [{ data: '2027-01-10', valor: 80 }], '2027-02-01').confianca).toBe('risco');
  });

  it('sem leitura → Sem leitura; sem partida, meta, prazo ou título → Meta vaga', () => {
    expect(ritmoDoKr(regua, [], hoje).confianca).toBe('sem_leitura');
    expect(ritmoDoKr({ ...regua, baseline: null }, [{ data: hoje, valor: 1 }], hoje).confianca).toBe('vaga');
    expect(faltamNoKr({ titulo: '', baseline: null, meta: 5, prazo: null })).toEqual(['titulo', 'partida', 'prazo']);
    expect(faltamNoKr({ titulo: 'X', baseline: 5, meta: 5, prazo: '2026-12-31' })).toEqual(['caminho']);
  });

  it('sem data de partida, a trilha começa na primeira leitura', () => {
    const r = ritmoDoKr({ ...regua, inicio: null }, [{ data: '2026-07-02', valor: 10 }], '2026-07-02');
    expect(r.esperado).toBe(0);
    expect(r.confianca).toBe('ritmo');
  });

  it('leitura vencida passa de 45 dias', () => {
    expect(ritmoDoKr(regua, [{ data: '2026-05-18', valor: 50 }], hoje).leituraVencida).toBe(false); // 45
    expect(ritmoDoKr(regua, [{ data: '2026-05-17', valor: 50 }], hoje).leituraVencida).toBe(true); // 46
  });
});

describe('confiança do plano', () => {
  it('conta só KRs de objetivos ativos', () => {
    const ativo = objetivo(), fechado = objetivo({ status: 'atingido' });
    const ritmos = ritmosDoPlano(
      [ativo, fechado],
      [kr({ objetivo_id: ativo.id }), kr({ objetivo_id: ativo.id, baseline: null }), kr({ objetivo_id: fechado.id })],
      [],
      '2026-07-02',
    );
    expect(ritmos.size).toBe(2);
    expect(contarConfianca(ritmos.values())).toEqual({ ritmo: 0, atencao: 0, risco: 0, sem_leitura: 1, vaga: 1 });
  });
});

describe('revisaoDoPlano', () => {
  const hoje = '2026-12-20';
  const motivos = (pinos: PinoRevisao[], alvo: string) => pinos.filter(p => p.id === alvo).map(p => p.motivo);

  it('objetivo sem KR, sem iniciativa e sem dono', () => {
    const o = objetivo({ dono_id: null });
    const pinos = revisaoDoPlano({ objetivos: [o], krs: [], medicoes: [], iniciativas: [] }, hoje);
    expect(motivos(pinos, o.id)).toEqual(['sem_kr', 'objetivo_sem_iniciativa', 'sem_dono']);
  });

  it('KR incompleto: pino de meta vaga com o que falta, e nenhum de leitura', () => {
    const o = objetivo();
    const k = kr({ objetivo_id: o.id, baseline: null });
    const pinos = revisaoDoPlano({ objetivos: [o], krs: [k], medicoes: [], iniciativas: [] }, hoje);
    expect(pinos.find(p => p.motivo === 'kr_incompleto')?.faltam).toEqual(['partida']);
    expect(motivos(pinos, k.id)).toEqual(['kr_incompleto', 'kr_sem_iniciativa']);
  });

  it('KR com régua: sem leitura, ou leitura vencida com os dias', () => {
    const o = objetivo();
    const k1 = kr({ objetivo_id: o.id }), k2 = kr({ objetivo_id: o.id });
    const ini = [k1, k2].map(k => iniciativa({ objetivo_id: o.id, kr_id: k.id, fim_plano_atual: '2027-03-01' }));
    const pinos = revisaoDoPlano({
      objetivos: [o], krs: [k1, k2],
      medicoes: [medicao({ objetivo_id: o.id, kr_id: k2.id, data: '2026-09-26', valor: 10 })],
      iniciativas: ini,
    }, hoje);
    expect(motivos(pinos, k1.id)).toEqual(['sem_leitura']);
    expect(pinos.find(p => p.id === k2.id)).toMatchObject({ motivo: 'leitura_vencida', dias: 85 });
  });

  it('lacuna: só a iniciativa ABERTA do PRÓPRIO objetivo move o KR', () => {
    const a = objetivo(), b = objetivo();
    const k = kr({ objetivo_id: a.id });
    const pinos = revisaoDoPlano({
      objetivos: [a, b], krs: [k], medicoes: [],
      iniciativas: [
        iniciativa({ objetivo_id: a.id, kr_id: k.id, status: 'concluida' }),
        iniciativa({ objetivo_id: b.id, kr_id: k.id }),
      ],
    }, hoje);
    expect(motivos(pinos, k.id)).toContain('kr_sem_iniciativa');
    expect(pinos.some(p => p.motivo === 'kr_de_outro_objetivo')).toBe(true);
  });

  it('iniciativa: não move KR, e as três regras de data', () => {
    const o = objetivo();
    const solta = iniciativa({ objetivo_id: o.id, fim_plano_original: '2026-12-18' });
    const invertida = iniciativa({ objetivo_id: o.id, inicio: '2027-02-01', fim_plano_atual: '2027-01-15' });
    const parada = iniciativa({ objetivo_id: o.id, status: 'aprovada', inicio: '2026-11-01', fim_plano_atual: '2027-06-01' });
    const pinos = revisaoDoPlano({ objetivos: [o], krs: [], medicoes: [], iniciativas: [solta, invertida, parada] }, hoje);
    expect(motivos(pinos, solta.id)).toEqual(['nao_move_kr', 'fim_vencido']);
    expect(pinos.find(p => p.id === solta.id && p.motivo === 'fim_vencido')?.dias).toBe(2);
    expect(motivos(pinos, invertida.id)).toEqual(['nao_move_kr', 'fim_antes_do_inicio']);
    expect(motivos(pinos, parada.id)).toEqual(['nao_move_kr', 'aprovada_sem_comecar']);
  });

  it('iniciativa encerrada não entra; objetivo não ativo também não', () => {
    const fechado = objetivo({ status: 'abandonado', dono_id: null });
    const pinos = revisaoDoPlano({
      objetivos: [fechado], krs: [], medicoes: [],
      iniciativas: [iniciativa({ status: 'cancelada', fim_plano_atual: '2026-01-01' })],
    }, hoje);
    expect(pinos).toEqual([]);
  });

  it('plano fechado não tem pino; a pauta sai na ordem dos tipos', () => {
    const o = objetivo();
    const k = kr({ objetivo_id: o.id, inicio: '2026-01-01', prazo: '2026-12-31' });
    const ok = revisaoDoPlano({
      objetivos: [o], krs: [k],
      medicoes: [medicao({ objetivo_id: o.id, kr_id: k.id, data: '2026-12-01', valor: 99 })],
      iniciativas: [iniciativa({ objetivo_id: o.id, kr_id: k.id, fim_plano_atual: '2027-01-31' })],
    }, hoje);
    expect(ok).toEqual([]);

    const sujo = revisaoDoPlano({
      objetivos: [objetivo({ dono_id: null })], krs: [], medicoes: [],
      iniciativas: [iniciativa({ fim_plano_atual: '2026-01-01' })],
    }, hoje);
    const tipos = sujo.map(p => p.tipo);
    expect(tipos).toEqual(['meta_vaga', 'lacuna', 'vinculo_fraco', 'datas', 'dono']);
    expect([...pinosPorTipo(sujo).keys()]).toEqual(['meta_vaga', 'lacuna', 'vinculo_fraco', 'leitura', 'datas', 'dono']);
  });
});

describe('iniciativasSemKr', () => {
  it('conta a mesma coisa que o pino "Vínculo fraco": aberta que não move KR do próprio objetivo', () => {
    const a = objetivo(), b = objetivo();
    const k = kr({ objetivo_id: a.id });
    const iniciativas = [
      iniciativa({ objetivo_id: a.id, kr_id: k.id }),                       // move
      iniciativa({ objetivo_id: a.id, kr_id: null }),                       // não declarou
      iniciativa({ objetivo_id: b.id, kr_id: k.id }),                       // KR de outro objetivo
      iniciativa({ objetivo_id: a.id, kr_id: null, status: 'concluida' }),  // encerrada não conta
    ];
    const ids = iniciativasSemKr(iniciativas, [k]).map(i => i.id);
    expect(ids).toEqual([iniciativas[1].id, iniciativas[2].id]);
    const pinos = revisaoDoPlano({ objetivos: [a, b], krs: [k], medicoes: [], iniciativas }, '2026-12-20');
    expect(pinos.filter(p => p.tipo === 'vinculo_fraco').map(p => p.id)).toEqual(ids);
  });
});
