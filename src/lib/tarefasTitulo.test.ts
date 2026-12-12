import { describe, it, expect } from 'vitest';
import { tituloDeTarefas } from './tarefasTitulo';

const BASE = { total: 181, atrasadas: 0, semDono: 0, semDonoEmRiscoCritico: 0 };

describe('tituloDeTarefas', () => {
  it('quadro vazio usa o texto fixo de reserva', () => {
    expect(tituloDeTarefas({ ...BASE, total: 0 })).toEqual({ texto: 'Tarefas e ações', destaque: false });
  });

  it('mitigação sem dono em risco crítico é o achado mais grave', () => {
    const t = tituloDeTarefas({ ...BASE, atrasadas: 4, semDono: 55, semDonoEmRiscoCritico: 10 });
    expect(t.texto).toBe('10 mitigações de risco crítico não têm dono');
    expect(t.destaque).toBe(true);
  });

  it('concorda no singular', () => {
    expect(tituloDeTarefas({ ...BASE, semDono: 1, semDonoEmRiscoCritico: 1 }).texto)
      .toBe('1 mitigação de risco crítico não tem dono');
  });

  it('sem risco crítico solto, o título é o atraso, com os sem dono ao lado', () => {
    expect(tituloDeTarefas({ ...BASE, atrasadas: 4, semDono: 55 }).texto)
      .toBe('4 tarefas atrasadas, 55 sem dono');
    expect(tituloDeTarefas({ ...BASE, atrasadas: 1 }).texto).toBe('1 tarefa atrasada');
  });

  it('sem atraso nem risco, diz que nada está atrasado', () => {
    expect(tituloDeTarefas({ ...BASE, semDono: 3 })).toEqual({
      texto: 'Nenhuma tarefa atrasada, 3 sem dono', destaque: false,
    });
    expect(tituloDeTarefas(BASE).texto).toBe('Nenhuma tarefa atrasada');
  });
});
