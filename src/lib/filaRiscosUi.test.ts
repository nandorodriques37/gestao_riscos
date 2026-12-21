import { describe, it, expect } from 'vitest';
import type { AcaoRisco, RiskRecord } from '../types';
import { filaDeDecisao } from './portfolioMetrics';
import { achadoDoTratamento, criticosDoGrupo, dicaDaFila, formaDoTratamento, textoTratamento, tituloDaFila } from './filaRiscosUi';

let seq = 0;
type R = RiskRecord & { id: string };
const risco = (r: Partial<R> = {}): R => ({
  id: `r${++seq}`, area: '', rotina: '', categoria: '', risco: 'Um risco', resposta: 'Mitigar',
  probab: null, impact: null, acoes: '', resultado: '', esforco: null, impacto2: null,
  gravidade: null, recurso: '', responsavel: '', status: '', obs: '', situacao: '', ...r,
});
const acao = (a: Partial<AcaoRisco> = {}): AcaoRisco => ({
  id: `a${++seq}`, risco_id: null, iniciativa_id: null, descricao: 'x', dono_id: null, prazo: null,
  indicador_sucesso: '', status: 'aberta', triagem: '', version: 1, updated_at: '', ...a,
});

describe('textoTratamento', () => {
  it('escreve o estado: nenhuma, N de M, concluída, aceito', () => {
    const r = risco();
    const t = (as: AcaoRisco[], rr: R = r) => filaDeDecisao([rr], as, []).grupos;
    expect(textoTratamento(t([]).sem_tratamento[0], [])).toBe('nenhuma ação');
    expect(textoTratamento(t([acao({ risco_id: r.id, status: 'concluida' })]).pronto_fechar[0], [])).toBe('ação concluída');
    expect(textoTratamento(t([
      acao({ risco_id: r.id, status: 'concluida' }), acao({ risco_id: r.id }), acao({ risco_id: r.id }),
    ]).em_tratamento[0], [])).toBe('1 de 3 ações');
    const aceito = risco({ resposta: 'Aceitar' });
    expect(textoTratamento(filaDeDecisao([aceito], [], []).grupos.aceito[0], [])).toBe('risco aceito');
  });
});

describe('formaDoTratamento', () => {
  it('sem ação alerta, em curso é meio círculo, entregue é o check', () => {
    const r = risco();
    const t = (as: AcaoRisco[], rr: R = r) => filaDeDecisao([rr], as, []).grupos;
    expect(formaDoTratamento(t([]).sem_tratamento[0])).toBe('atrasada');
    expect(formaDoTratamento(t([acao({ risco_id: r.id })]).em_tratamento[0])).toBe('em_andamento');
    expect(formaDoTratamento(t([acao({ risco_id: r.id, status: 'concluida' })]).pronto_fechar[0])).toBe('concluida');
  });
  it('risco aceito ou já mitigado sem ação não é alerta: fica sem forma', () => {
    const aceito = risco({ resposta: 'Aceitar' });
    expect(formaDoTratamento(filaDeDecisao([aceito], [], []).grupos.aceito[0])).toBeNull();
    const mitigado = risco({ situacao: 'mitigado' });
    expect(formaDoTratamento(filaDeDecisao([mitigado], [], []).grupos.mitigado[0])).toBeNull();
  });
});

describe('tituloDaFila', () => {
  it('afirma o número e tem reserva para zero', () => {
    expect(tituloDaFila(13)).toBe('13 riscos já foram tratados e ninguém os fechou');
    expect(tituloDaFila(1)).toBe('1 risco já foi tratado e ninguém o fechou');
    expect(tituloDaFila(0)).toBe('Nenhum risco esperando fechamento');
  });
});

describe('dicaDaFila e criticosDoGrupo', () => {
  it('começa pelos críticos prontos, agrupando pela área mais comum', () => {
    const rs = [
      risco({ area: 'S&OP', probab: 5, impact: 5 }), risco({ area: 'S&OP', probab: 5, impact: 4 }),
      risco({ area: 'CD', probab: 2, impact: 2 }),
    ];
    const as = rs.map(r => acao({ risco_id: r.id, status: 'concluida' }));
    const fila = filaDeDecisao(rs, as, []);
    expect(criticosDoGrupo(fila.grupos.pronto_fechar)).toHaveLength(2);
    expect(dicaDaFila(fila)).toContain('2 riscos críticos de S&OP');
  });
  it('sem prontos, sugere plano de ação; sem nada, null', () => {
    expect(dicaDaFila(filaDeDecisao([risco({ probab: 5, impact: 5 })], [], []))).toContain('1 risco crítico');
    expect(dicaDaFila(filaDeDecisao([], [], []))).toBeNull();
  });
});

describe('achadoDoTratamento', () => {
  const zero = { pronto_fechar: 0, sem_tratamento: 0, em_tratamento: 0, mitigado: 0, aceito: 0 };
  it('nomeia o maior grupo, com a base', () => {
    expect(achadoDoTratamento({ ...zero, pronto_fechar: 23, sem_tratamento: 12, em_tratamento: 10, mitigado: 1 }))
      .toBe('23 de 46 riscos estão prontos para fechar');
    expect(achadoDoTratamento({ ...zero, sem_tratamento: 3, em_tratamento: 1 }))
      .toBe('3 de 4 riscos estão sem tratamento');
  });
  it('concorda no singular, e empate fica com o que pede decisão antes', () => {
    expect(achadoDoTratamento({ ...zero, em_tratamento: 1 })).toBe('1 de 1 risco está em tratamento');
    expect(achadoDoTratamento({ ...zero, pronto_fechar: 2, em_tratamento: 2 }))
      .toBe('2 de 4 riscos estão prontos para fechar');
  });
  it('sem risco na fila, a reserva', () => {
    expect(achadoDoTratamento(zero)).toBe('Ainda não há risco para acompanhar o tratamento');
  });
});
