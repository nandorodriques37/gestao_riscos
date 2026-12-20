import { describe, expect, it } from 'vitest';
import { trechoDaBusca } from './trechoBusca';

describe('trechoDaBusca', () => {
  const campos = [
    { rotulo: 'Detalhes', texto: 'Revisar a régua' },
    { rotulo: 'Observações', texto: 'Não emitir programado - ajustar lead time do CD10' },
  ];

  it('sem busca ou com o termo no título, não há trecho', () => {
    expect(trechoDaBusca('', 'Plano', campos)).toBeNull();
    expect(trechoDaBusca('plano', 'Plano de excessos', campos)).toBeNull();
  });

  it('mostra o primeiro campo que casa, com o termo como está escrito', () => {
    const t = trechoDaBusca('LEAD', 'Pedido DRYLOCK', campos);
    expect(t).toEqual({ rotulo: 'Observações', antes: 'Não emitir programado - ajustar ', achado: 'lead', depois: ' time do CD10' });
  });

  it('casa sem acento e preserva o original', () => {
    const t = trechoDaBusca('regua', 'X', campos);
    expect(t?.rotulo).toBe('Detalhes');
    expect(t?.achado).toBe('régua');
  });

  it('corta o contexto longo com reticências', () => {
    const longo = 'a'.repeat(100) + ' alvo ' + 'b'.repeat(100);
    const t = trechoDaBusca('alvo', 'X', [{ rotulo: 'Obs', texto: longo }]);
    expect(t?.antes.startsWith('…')).toBe(true);
    expect(t?.depois.endsWith('…')).toBe(true);
    expect(t?.achado).toBe('alvo');
  });

  it('nenhum campo casa: null', () => {
    expect(trechoDaBusca('zzz', 'X', campos)).toBeNull();
  });
});
