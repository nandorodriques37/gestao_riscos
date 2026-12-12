import { describe, it, expect } from 'vitest';
import { normTaskStatus, taskStatusKind } from './taskCalculations';

describe('normTaskStatus', () => {
  it('vazio/null → A fazer', () => {
    expect(normTaskStatus('')).toBe('A fazer');
    expect(normTaskStatus(null)).toBe('A fazer');
    expect(normTaskStatus(undefined)).toBe('A fazer');
  });

  it('contém ANDAMENTO (case-insensitive) → Em andamento', () => {
    expect(normTaskStatus('EM ANDAMENTO')).toBe('Em andamento');
    expect(normTaskStatus('andamento')).toBe('Em andamento');
  });

  it('contém CONCLU → Concluída', () => {
    expect(normTaskStatus('CONCLUÍDA')).toBe('Concluída');
    expect(normTaskStatus('concluido')).toBe('Concluída');
  });

  it('mantém valores que não casam as regras', () => {
    expect(normTaskStatus('Pausada')).toBe('Pausada');
  });
});

describe('taskStatusKind', () => {
  it('mapeia o status normalizado', () => {
    expect(taskStatusKind('Em andamento')).toBe('atencao');
    expect(taskStatusKind('Concluída')).toBe('ok');
    expect(taskStatusKind('A fazer')).toBe('neutro');
  });
});
