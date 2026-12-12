import { describe, it, expect } from 'vitest';
import { TAREFA_EM_BRANCO, temErros, validarNovaTarefa } from './tarefaNova';

const ok = { tarefa: 'Revisar o pedido', prazo: '2026-12-20' };

describe('validarNovaTarefa', () => {
  it('tarefa livre completa não tem erro', () => {
    const erros = validarNovaTarefa(ok, 'João Fernando');
    expect(erros).toEqual({});
    expect(temErros(erros)).toBe(false);
  });

  it('diz o que falta, campo a campo, em português', () => {
    expect(validarNovaTarefa({ tarefa: '', prazo: null }, '')).toEqual({
      tarefa: 'Diga o que precisa ser feito.',
      dono: 'Escolha quem responde por esta tarefa.',
      prazo: 'Defina o prazo combinado.',
    });
  });

  it('espaço em branco não conta como preenchido', () => {
    const erros = validarNovaTarefa({ tarefa: '   ', prazo: '2026-12-20' }, '  ');
    expect(Object.keys(erros)).toEqual(['tarefa', 'dono']);
  });

  it('rotina é isenta de prazo, mas não de dono', () => {
    expect(validarNovaTarefa({ tarefa: 'Conferir', prazo: null }, 'João', { rotina: true })).toEqual({});
    expect(validarNovaTarefa({ tarefa: 'Conferir', prazo: null }, '', { rotina: true }))
      .toEqual({ dono: 'Escolha quem responde por esta tarefa.' });
  });

  it('mitigação vinda do plano de ação é isenta de dono e prazo, mas o título continua obrigatório', () => {
    expect(validarNovaTarefa({ tarefa: 'Contratar', prazo: null }, '', { vinculada: true })).toEqual({});
    expect(validarNovaTarefa({ tarefa: '', prazo: null }, '', { vinculada: true }))
      .toEqual({ tarefa: 'Diga o que precisa ser feito.' });
  });
});

describe('TAREFA_EM_BRANCO', () => {
  it('nasce sem dono, sem prazo e no Depois — o Agora é escolha', () => {
    expect(TAREFA_EM_BRANCO).toMatchObject({ tarefa: '', prazo: null, dono_id: null, fila: 'depois' });
  });
});
