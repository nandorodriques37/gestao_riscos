import { describe, it, expect } from 'vitest';
import { efeitoDaConclusao, textoDoEfeito } from './efeitoConclusao';

const t = (id: string, p: { status?: string; risco_id?: string | null; iniciativa_id?: string | null } = {}) => ({
  id, status: p.status ?? 'A fazer', risco_id: p.risco_id === undefined ? 'r1' : p.risco_id, iniciativa_id: p.iniciativa_id ?? null,
});
const RISCO = { risco: 'Ruptura', resposta: 'Mitigar', situacao: 'validado' as const };
const INIS = [{ id: 'i1', nome: 'Motor de pedidos', status: 'em_execucao' }] as never[];

describe('efeitoDaConclusao', () => {
  it('última mitigação aberta: o risco fica pronto para fechar', () => {
    const a = t('a');
    const e = efeitoDaConclusao(a, [a, t('b', { status: 'Concluída' }), t('c', { status: 'Cancelada' })], RISCO, []);
    expect(e).toEqual({ tipo: 'pronto_fechar', risco: 'Ruptura' });
    expect(textoDoEfeito(e!)).toContain('fica pronto para fechar');
  });

  it('com outras abertas, diz quantas restam', () => {
    const a = t('a');
    const e = efeitoDaConclusao(a, [a, t('b'), t('c', { status: 'Em andamento' })], RISCO, []);
    expect(e).toEqual({ tipo: 'restam', risco: 'Ruptura', restam: 2 });
    expect(textoDoEfeito(e!)).toBe('“Ruptura” ainda tem 2 mitigações abertas.');
  });

  it('ligada a iniciativa aberta: o risco só muda quando ela concluir', () => {
    const a = t('a', { iniciativa_id: 'i1' });
    expect(efeitoDaConclusao(a, [a], RISCO, INIS)).toEqual({ tipo: 'pela_iniciativa', risco: 'Ruptura', iniciativa: 'Motor de pedidos' });
  });

  it('tarefa livre, risco aceito ou já mitigado: nada a dizer', () => {
    const livre = t('a', { risco_id: null });
    expect(efeitoDaConclusao(livre, [livre], RISCO, [])).toBeNull();
    const a = t('a');
    expect(efeitoDaConclusao(a, [a], { ...RISCO, resposta: 'Aceitar' }, [])).toBeNull();
    expect(efeitoDaConclusao(a, [a], { ...RISCO, situacao: 'mitigado' }, [])).toBeNull();
    expect(efeitoDaConclusao(a, [a], undefined, [])).toBeNull();
  });
});
