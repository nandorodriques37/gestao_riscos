import { afterEach, expect, it, vi } from 'vitest';
import { canNavigate, guardNavigation, modoAoAbrirRiscos, readRoute, recorteNaTela, routeHash, temGuard } from './navigation';

const soltar: Array<() => void> = [];
afterEach(() => { soltar.splice(0).forEach(f => f()); });
const registrar = (g: () => boolean | Promise<boolean>) => { soltar.push(guardNavigation(g)); };

it('sem guard, navega', async () => {
  expect(temGuard()).toBe(false);
  expect(await canNavigate()).toBe(true);
});
it('guard assíncrono que nega bloqueia, e que aceita libera', async () => {
  let resposta = false;
  registrar(async () => resposta);
  expect(temGuard()).toBe(true);
  expect(await canNavigate()).toBe(false);
  resposta = true;
  expect(await canNavigate()).toBe(true);
});
it('para no primeiro "não": o guard seguinte nem pergunta', async () => {
  const depois = vi.fn(() => true);
  registrar(() => false);
  registrar(depois);
  expect(await canNavigate()).toBe(false);
  expect(depois).not.toHaveBeenCalled();
});
it('guard removido deixa de valer', async () => {
  const soltarGuard = guardNavigation(() => false);
  expect(await canNavigate()).toBe(false);
  soltarGuard();
  expect(await canNavigate()).toBe(true);
});

it('a página aberta da aba Anotações vai e volta pela URL', () => {
  const rota = readRoute('#tab=anotacoes&nota=abc-123');
  expect(rota.tab).toBe('anotacoes');
  expect(rota.nota).toBe('abc-123');
  expect(readRoute(routeHash(rota))).toEqual(rota);
});
it('sem página na URL, nota é null; destino desconhecido cai no Painel', () => {
  expect(readRoute('#tab=anotacoes').nota).toBeNull();
  expect(readRoute('#tab=cadernos&nota=x').tab).toBe('painel');
});

it('a aba Riscos abre na leitura que o botão pediu', () => {
  expect(modoAoAbrirRiscos(null, 'fila')).toBe('fila');
  expect(modoAoAbrirRiscos(undefined, 'analise')).toBe('analise');
});
it('recorte só existe na Tabela, e por isso manda nela', () => {
  expect(modoAoAbrirRiscos('risco_sem_tratamento')).toBe('tabela');
  expect(modoAoAbrirRiscos('risco_sem_tratamento', 'fila')).toBe('tabela');
});
it('sem recorte e sem pedido, fica a última leitura usada', () => {
  expect(modoAoAbrirRiscos()).toBeNull();
});

it('a faixa do recorte só aparece onde a lista está recortada: em Riscos, na Tabela', () => {
  const riscos = { tab: 'registro', recorte: 'risco_sem_tratamento' } as const;
  expect(recorteNaTela(riscos, 'tabela')).toBe('risco_sem_tratamento');
  expect(recorteNaTela(riscos, 'fila')).toBeNull();
  expect(recorteNaTela(riscos, 'analise')).toBeNull();
  expect(recorteNaTela({ tab: 'tarefas', recorte: 'trabalho_atrasado' }, 'fila')).toBe('trabalho_atrasado');
  expect(recorteNaTela({ tab: 'tarefas', recorte: null }, 'tabela')).toBeNull();
});

it('o endereço da antiga aba Priorização abre a vista Matriz de Iniciativas', () => {
  const rota = readRoute('#tab=priorizacao');
  expect([rota.tab, rota.vista]).toEqual(['iniciativas', 'matriz']);
  // E a rota que o app escreve a partir dela já é a nova.
  expect(routeHash(rota)).toBe('#tab=iniciativas&vista=matriz');
  expect(readRoute(routeHash(rota))).toEqual(rota);
  expect(readRoute('#tab=iniciativas').vista).toBeNull();
});
