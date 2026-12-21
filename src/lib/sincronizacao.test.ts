import { expect, it } from 'vitest';
import { estadoDaSincronizacao } from './sincronizacao';

const base = { comErro: false, carregando: false, gravacoes: [], pendente: false };

it('sem nada em aberto, está sincronizado', () => {
  expect(estadoDaSincronizacao(base)).toEqual({ state: 'idle', label: 'Sincronizado' });
  expect(estadoDaSincronizacao({ ...base, gravacoes: ['saved'] }).state).toBe('idle');
});

it('lendo ou gravando, avisa que está salvando', () => {
  expect(estadoDaSincronizacao({ ...base, carregando: true }).state).toBe('saving');
  expect(estadoDaSincronizacao({ ...base, gravacoes: ['saved', 'saving'], pendente: true })).toEqual({ state: 'saving', label: 'Salvando…' });
});

it('mensagem de erro na tela é falha', () => {
  expect(estadoDaSincronizacao({ ...base, comErro: true, gravacoes: ['saving'] })).toEqual({ state: 'error', label: 'Falha ao sincronizar' });
});

it('aviso dispensado com gravação ainda na fila continua sendo falha', () => {
  expect(estadoDaSincronizacao({ ...base, gravacoes: ['error'], pendente: true }).state).toBe('error');
});

it('recusa ou conflito já dispensado não é falha: a tela voltou ao que o servidor tem', () => {
  expect(estadoDaSincronizacao({ ...base, gravacoes: ['error', 'conflict'] }).state).toBe('idle');
});
