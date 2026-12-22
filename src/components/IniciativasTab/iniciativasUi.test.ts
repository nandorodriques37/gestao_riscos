import { describe, expect, it } from 'vitest';
import type { Iniciativa, Marco } from '../../types';
import { comecePorAqui } from './iniciativasUi';

const ini = (id: string, status: Iniciativa['status']) => ({ id, nome: id, status } as Iniciativa);
const semData = (id: string, iniciativa_id: string) => ({
  id, nome: id, iniciativa_id, status: 'previsto', data_plano_original: null, data_plano_atual: null, data_real: null,
} as Marco);

const sugerir = (iniciativas: Iniciativa[], marcos: Marco[]) => (
  comecePorAqui({ vencidas: [], iniciativas, marcos, atrasadas: [], semMarco: [], hoje: '2026-12-21' })
);

describe('comecePorAqui', () => {
  it('marco sem data: não conta nem aponta o de iniciativa encerrada', () => {
    const r = sugerir(
      [ini('pronta', 'concluida'), ini('desistida', 'cancelada'), ini('viva', 'em_execucao')],
      [semData('m1', 'pronta'), semData('m2', 'desistida'), semData('m3', 'viva')],
    );
    expect(r).toMatchObject({ kind: 'sem_data', n: 1, marco: { id: 'm3' }, iniciativa: { id: 'viva' } });
  });

  it('só iniciativa encerrada com marco sem data: nada a recomendar', () => {
    expect(sugerir([ini('pronta', 'concluida')], [semData('m1', 'pronta')])).toBeNull();
  });
});
