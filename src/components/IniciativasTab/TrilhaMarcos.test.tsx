// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Marco } from '../../types';
import { TrilhaMarcos } from './TrilhaMarcos';

afterEach(cleanup);

const marco = (id: string, original: string, atual: string): Marco => ({
  id, iniciativa_id: 'i1', nome: id, criterio_aceite: '', data_plano_original: original, data_plano_atual: atual,
  data_real: null, status: 'nao_iniciado', motivo_replanejamento: '', obs: '', position: 0, version: 1, updated_at: '',
} as unknown as Marco);

describe('TrilhaMarcos', () => {
  it('só o marco que foi para depois leva o traço de atraso', () => {
    render(<TrilhaMarcos marcos={[
      marco('adiado', '2026-03-01', '2026-06-01'),
      marco('antecipado', '2026-09-01', '2026-08-01'),
      marco('no prazo', '2026-10-01', '2026-10-01'),
    ]} />);
    const tracos = [...document.querySelectorAll('.trilha-slip')].map(e => e.getAttribute('data-atrasou'));
    expect(tracos).toEqual(['true', null]);
    const fantasmas = [...document.querySelectorAll('.trilha-fantasma')].map(e => e.getAttribute('data-atrasou'));
    expect(fantasmas).toEqual(['true', null]);
  });
});
