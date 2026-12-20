import { describe, expect, it } from 'vitest';
import { acaoDoPino, listarFaltas, textoDoMotivo, tituloDoPlano } from './planoUi';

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
