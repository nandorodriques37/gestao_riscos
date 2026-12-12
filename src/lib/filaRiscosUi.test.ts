import { describe, it, expect } from 'vitest';
import type { AcaoRisco, RiskRecord } from '../types';
import { filaDeDecisao } from './portfolioMetrics';
import { criticosDoGrupo, dicaDaFila, textoTratamento, tituloDaFila } from './filaRiscosUi';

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
