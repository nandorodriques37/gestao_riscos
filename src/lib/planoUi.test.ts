import { describe, expect, it } from 'vitest';
import type { TipoPino } from './planoKr';
import { acaoDoPino, listarFaltas, textoDoMotivo, tituloDaRevisao, tituloDoPlano } from './planoUi';

const zero = { ritmo: 0, atencao: 0, risco: 0, sem_leitura: 0, vaga: 0 };

describe('tituloDoPlano', () => {
  it('sem objetivo ativo, a tela usa o texto de reserva', () => {
    expect(tituloDoPlano(zero, 0)).toBeNull();
  });
  it('objetivos sem KR dizem isso', () => {
    expect(tituloDoPlano(zero, 3)).toBe('3 objetivos ativos e nenhum KR definido');
  });
  it('risco vem antes de tudo e soma o que está sem número', () => {
    expect(tituloDoPlano({ ...zero, risco: 1, sem_leitura: 1, vaga: 2 }, 6)).toBe('1 de 4 KRs fora do ritmo; 3 ainda sem número');
  });
  it('atenção concorda em número', () => {
    expect(tituloDoPlano({ ...zero, atencao: 1, ritmo: 1 }, 2)).toBe('1 de 2 KRs pede atenção');
    expect(tituloDoPlano({ ...zero, atencao: 2 }, 2)).toBe('2 de 2 KRs pedem atenção');
  });
  it('tudo no ritmo', () => {
    expect(tituloDoPlano({ ...zero, ritmo: 3 }, 2)).toBe('Os 3 KRs estão no ritmo');
  });
});

describe('textos dos pinos', () => {
  it('lista as faltas com "e" no fim', () => {
    expect(listarFaltas(['partida', 'meta', 'prazo'])).toBe('ponto de partida, meta e prazo');
  });
  it('o motivo carrega os dias', () => {
    expect(textoDoMotivo({ motivo: 'fim_vencido', dias: 12 })).toBe('fim venceu há 12 dias');
    expect(textoDoMotivo({ motivo: 'fim_vencido', dias: 1 })).toBe('fim venceu ontem');
  });
  it('o verbo segue o motivo onde o do tipo não serve', () => {
    expect(acaoDoPino({ tipo: 'meta_vaga', motivo: 'sem_kr' })).toBe('Definir KR');
    expect(acaoDoPino({ tipo: 'meta_vaga', motivo: 'kr_incompleto' })).toBe('Completar KR');
    expect(acaoDoPino({ tipo: 'lacuna', motivo: 'objetivo_sem_iniciativa' })).toBe('Criar iniciativa');
    expect(acaoDoPino({ tipo: 'lacuna', motivo: 'kr_sem_iniciativa' })).toBe('Vincular iniciativa');
  });
});

describe('tituloDaRevisao', () => {
  const pinos = (...tipos: TipoPino[]) => tipos.map(tipo => ({ tipo }));
  const texto = (...tipos: TipoPino[]) => { const t = tituloDaRevisao(pinos(...tipos)); return t.antes + t.alarme + t.depois; };

  it('diz quantos pontos há e quantos são do primeiro tipo da pauta', () => {
    expect(texto('meta_vaga', 'meta_vaga', 'lacuna')).toBe('A revisão achou 3 pontos no plano; 2 são metas vagas');
    expect(texto('vinculo_fraco', 'dono', 'dono')).toBe('A revisão achou 3 pontos no plano; 1 é vínculo fraco');
    expect(tituloDaRevisao(pinos('meta_vaga', 'lacuna')).alarme).toBe('2 pontos');
  });

  it('quando todos são do mesmo tipo, não separa parte de todo', () => {
    expect(texto('dono')).toBe('A revisão achou 1 ponto no plano: 1 objetivo sem dono');
    expect(texto('datas', 'datas')).toBe('A revisão achou 2 pontos no plano: 2 datas a rever');
  });

  it('sem pino, afirma isso sem alarme', () => {
    expect(tituloDaRevisao([])).toEqual({ antes: 'A revisão não achou nada a corrigir no plano', alarme: '', depois: '' });
  });
});
