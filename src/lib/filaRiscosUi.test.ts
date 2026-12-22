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
  type Caso = { riscos: Partial<R>[]; prontos?: number };
  /** Os `prontos` primeiros riscos ganham uma ação concluída; os demais ficam sem ação. */
  function fila({ riscos, prontos = 0 }: Caso) {
    const rs = riscos.map(risco);
    return filaDeDecisao(rs, rs.slice(0, prontos).map(r => acao({ risco_id: r.id, status: 'concluida' })), []);
  }
  const frase = (d: ReturnType<typeof dicaDaFila>) => d && `${d.antes}[${d.alvo}]${d.depois}`;
  const critico = { probab: 5, impact: 5 };

  it('começa pelos críticos prontos e diz de que área é a maioria', () => {
    const f = fila({
      riscos: [{ ...critico, area: 'S&OP' }, { ...critico, area: 'S&OP' }, { ...critico, area: 'TI' }, { probab: 2, impact: 2, area: 'S&OP' }],
      prontos: 4,
    });
    expect(criticosDoGrupo(f.grupos.pronto_fechar)).toHaveLength(3);
    const d = dicaDaFila(f);
    expect(frase(d)).toBe('feche os [3 riscos críticos] com ação concluída; 2 são de S&OP. Você confere a lista antes.');
    expect(d).toMatchObject({ faz: 'fechar', botao: 'Fechar os 3' });
    // O botão age exatamente sobre os riscos de que a frase fala.
    expect(d?.riscos).toEqual(criticosDoGrupo(f.grupos.pronto_fechar));
  });

  it('todos da mesma área: a área entra na frase, sem repetir a conta', () => {
    const d = dicaDaFila(fila({ riscos: [{ ...critico, area: 'CD' }, { ...critico, area: 'CD' }], prontos: 2 }));
    expect(frase(d)).toBe('feche os [2 riscos críticos] de CD com ação concluída. Você confere a lista antes.');
  });

  it('sem área que se repita, não cita nenhuma', () => {
    const d = dicaDaFila(fila({ riscos: [{ ...critico, area: 'CD' }, { ...critico, area: '' }], prontos: 2 }));
    expect(frase(d)).toBe('feche os [2 riscos críticos] com ação concluída. Você confere a lista antes.');
  });

  it('um só pronto é chamado pelo nome', () => {
    const c = dicaDaFila(fila({ riscos: [{ ...critico, risco: 'Atraso no CD' }], prontos: 1 }));
    expect(frase(c)).toBe('feche [Atraso no CD]: é crítico e a ação terminou.');
    expect(c).toMatchObject({ faz: 'fechar', botao: 'Fechar o risco' });
    const m = dicaDaFila(fila({ riscos: [{ probab: 2, impact: 2, risco: 'Erro de cadastro' }], prontos: 1 }));
    expect(frase(m)).toBe('feche [Erro de cadastro]: a ação terminou e falta dizer se a ameaça caiu.');
  });

  it('prontos sem nenhum crítico: fecha todos os prontos', () => {
    const d = dicaDaFila(fila({ riscos: [{ probab: 2, impact: 2 }, { probab: null, impact: null }], prontos: 2 }));
    expect(frase(d)).toBe('feche os [2 riscos] com ação concluída. Você confere a lista antes.');
    expect(d).toMatchObject({ faz: 'fechar', botao: 'Fechar os 2' });
    expect(d?.riscos).toHaveLength(2);
  });

  it('sem prontos, pede o plano de ação do mais crítico, que é o que o botão abre', () => {
    const d = dicaDaFila(fila({ riscos: [{ probab: 4, impact: 4, risco: 'Segundo' }, { ...critico, risco: 'Primeiro' }, { probab: 1, impact: 1 }] }));
    expect(frase(d)).toBe('crie o plano de ação de [Primeiro], o primeiro dos 2 críticos sem nenhuma ação.');
    expect(d).toMatchObject({ faz: 'tratar', botao: 'Criar plano de ação' });
    expect(d?.riscos[0].risco.risco).toBe('Primeiro');
    expect(frase(dicaDaFila(fila({ riscos: [{ ...critico, risco: 'Único' }] })))).toBe('crie o plano de ação de [Único]: é crítico e não tem nenhuma ação.');
    expect(frase(dicaDaFila(fila({ riscos: [{ probab: 2, impact: 2, risco: 'A' }, { probab: 1, impact: 1, risco: 'B' }] }))))
      .toBe('crie o plano de ação de [A], o primeiro dos 2 sem tratamento.');
    expect(frase(dicaDaFila(fila({ riscos: [{ probab: 1, impact: 1, risco: 'B' }] })))).toBe('crie o plano de ação de [B]: é o único sem tratamento.');
  });

  it('sem nada esperando decisão, null', () => {
    expect(dicaDaFila(filaDeDecisao([], [], []))).toBeNull();
    const r = risco(critico);
    expect(dicaDaFila(filaDeDecisao([r], [acao({ risco_id: r.id })], []))).toBeNull();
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
