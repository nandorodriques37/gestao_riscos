import { describe, it, expect } from 'vitest';
import { estadoDoChip, FILA_PADRAO, montarTarefa, MAX_TITULO_TAREFA, rotuloDoChip, tituloDaTarefa, validarPedido } from './tarefaDeNota';

describe('validarPedido', () => {
  it('exige dono e prazo; a fila padrão é Próximo', () => {
    expect(FILA_PADRAO).toBe('proximo');
    expect(validarPedido({ donoId: '', prazo: '', fila: 'proximo' })).toEqual({
      dono: 'Escolha quem responde por ela.',
      prazo: 'Diga até quando.',
    });
    expect(validarPedido({ donoId: 'p1', prazo: '2026-12-20', fila: 'agora' })).toEqual({});
  });
  it('recusa data que não existe', () => {
    expect(validarPedido({ donoId: 'p1', prazo: '2026-02-30', fila: 'depois' }).prazo).toBe('Data inválida.');
  });
});

describe('montarTarefa', () => {
  it('manda título, fila, dono e prazo — e só isso', () => {
    expect(montarTarefa({ texto: '  Ligar para\no fornecedor  ', donoId: 'p1', prazo: '2026-12-20', fila: 'proximo' }))
      .toEqual({ tarefa: 'Ligar para o fornecedor', fila: 'proximo', dono_id: 'p1', prazo: '2026-12-20' });
  });
  it('corta título longo no limite, com reticências', () => {
    const t = tituloDaTarefa('palavra '.repeat(80));
    expect(t.length).toBeLessThanOrEqual(MAX_TITULO_TAREFA);
    expect(t.endsWith('…')).toBe(true);
  });
});

describe('estadoDoChip', () => {
  it('lê o estado vivo da tarefa', () => {
    expect(estadoDoChip({ status: 'A fazer' }, false)).toBe('aberta');
    expect(estadoDoChip({ status: 'Em andamento' }, false)).toBe('aberta');
    expect(estadoDoChip({ status: 'CONCLUÍDO' }, false)).toBe('concluida');
    expect(estadoDoChip({ status: 'Cancelada' }, false)).toBe('cancelada');
  });
  it('tarefa ausente: carregando enquanto a lista não veio, removida depois', () => {
    expect(estadoDoChip(undefined, true)).toBe('carregando');
    expect(estadoDoChip(undefined, false)).toBe('removida');
  });
});

describe('rotuloDoChip', () => {
  it('usa o primeiro nome', () => {
    expect(rotuloDoChip('Fulano de Tal')).toBe('tarefa · Fulano');
    expect(rotuloDoChip('')).toBe('tarefa');
  });
});
