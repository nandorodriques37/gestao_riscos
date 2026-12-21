// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { AcaoRisco, Iniciativa, Objetivo, StoredRiskRecord, StoredTask } from '../../types';
import { PainelTab } from './PainelTab';

// A atividade recente lê o servidor; aqui ela não é o assunto.
vi.mock('../../lib/auditoriaApi', () => ({ buscarAuditoria: vi.fn(async () => []) }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T12:00:00'));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function risco(id: string, r: Partial<StoredRiskRecord> = {}): StoredRiskRecord {
  return {
    id, version: 1, area: 'S&OP', rotina: '', categoria: '', risco: `Risco ${id}`, resposta: 'Mitigar',
    probab: 5, impact: 5, acoes: '', resultado: '', esforco: null, impacto2: null, gravidade: null,
    recurso: '', responsavel: '', status: '', obs: '', situacao: '', exposicao_rs: null, ...r,
  };
}
const acao = (id: string, risco_id: string, status: AcaoRisco['status']): AcaoRisco => ({
  id, risco_id, iniciativa_id: null, descricao: 'x', dono_id: 'p', prazo: null,
  indicador_sucesso: '', status, triagem: '', version: 1, updated_at: '',
});
const tarefa = (id: string): StoredTask => ({
  id, tarefa: `Tarefa ${id}`, tipo: '', detalhes: '', status: 'A fazer', responsavel: '', obs: '',
  prazo: '2027-06-01', fila: 'depois', dono_id: null, risco_id: null, triagem: '', version: 1,
} as unknown as StoredTask);

// Um objetivo sem iniciativa (1 elo), três riscos sem ação (3), dois tratados
// por mitigação autônoma (2) e uma linha em branco com ação concluída — que não
// é risco, e não pode entrar em conta nenhuma.
const objetivos = [
  { id: 'o', descricao: 'Disponibilidade', status: 'ativo', prazo: null, dono_id: 'p', version: 1 },
] as Objetivo[];
const riscos = [
  risco('s1'), risco('s2'), risco('s3'),
  risco('t1'), risco('t2'),
  risco('b', { risco: '  ' }),
];
const acoes = [acao('a1', 't1', 'aberta'), acao('a2', 't2', 'concluida'), acao('a3', 'b', 'concluida')];

function montar(tarefas: StoredTask[] = []) {
  const pf = {
    portfolio: {
      objetivos, iniciativas: [] as Iniciativa[], krs: [], medicoes: [], marcos: [], acoes_risco: acoes,
      pessoas: [{ id: 'p', nome: 'Ana', ativo: true, dias_projeto_mes: 10 }],
    },
    loading: false,
  } as unknown as UsePortfolio;
  const onIrPara = vi.fn();
  render(
    <PainelTab
      records={riscos} pf={pf} tarefas={tarefas}
      onIrPara={onIrPara} onAbrirIniciativa={vi.fn()} onAbrirRisco={vi.fn()}
    />,
  );
  return { onIrPara };
}

const lacunas = () => [...document.querySelectorAll('.lacuna')].map(l => ({
  titulo: l.querySelector('.lacuna-titulo')?.textContent,
  n: Number(l.querySelector('.lacuna-n')?.textContent),
}));

it('os elos soltos vêm do maior para o menor, como o subtítulo diz', () => {
  montar();
  expect(lacunas()).toEqual([
    { titulo: 'Risco aberto sem tratamento', n: 3 },
    { titulo: 'Risco que não sustenta objetivo nenhum', n: 2 },
    { titulo: 'Objetivo ativo sem iniciativa ativa', n: 1 },
  ]);
  expect(screen.getByText('6 elos soltos')).toBeTruthy();
});

it('empate mantém a ordem da cadeia: objetivo, iniciativa, risco, trabalho', () => {
  montar([tarefa('x')]);
  expect(lacunas().slice(2).map(l => l.titulo)).toEqual([
    'Objetivo ativo sem iniciativa ativa', 'Tarefa ou ação aberta sem dono',
  ]);
});

it('a linha em branco não conta como risco aberto nem como tratamento entregue', () => {
  montar();
  expect(screen.getByText('5 riscos abertos, nenhum com exposição declarada')).toBeTruthy();
  const tratamento = screen.getByText('Tratamento dos riscos').parentElement as HTMLElement;
  expect(within(tratamento).getByRole('img').getAttribute('aria-label'))
    .toBe('Tratamento entregue: 1, Em tratamento: 1, Sem tratamento: 3');
});

it('o botão de cada elo diz quantos abre e leva ao recorte dele', () => {
  const { onIrPara } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir os 3' }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', 'risco_sem_tratamento');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir os 2' }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', 'risco_sem_objetivo');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir o objetivo' }));
  expect(onIrPara).toHaveBeenLastCalledWith('objetivos', 'objetivo_sem_iniciativa');
});

it('"prontos para fechar" abre a Fila, onde se declara; "como foram tratados" abre o Rastro', () => {
  const { onIrPara } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir a fila' }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', undefined, 'fila');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir o rastro' }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', undefined, 'rastro');
});

it('"prontos para atingir" leva à aba pelo nome que ela tem no menu', () => {
  const { onIrPara } = montar();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir o Plano' }));
  expect(onIrPara).toHaveBeenLastCalledWith('objetivos');
});

it('"Faltam dados" de risco abre a Tabela, onde o campo se preenche', () => {
  const { onIrPara } = montar();
  const painel = screen.getByRole('complementary', { name: 'Faltam dados' });
  fireEvent.click(within(painel).getByRole('button', { name: /Exposição em R\$/ }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', undefined, 'tabela');
});

it('"Comece por aqui" diz o que fecha o maior bloco, e quanto do total ele é', () => {
  montar();
  expect(screen.getByRole('note').textContent).toContain('Risco aberto sem tratamento: 3 de 6 elos soltos');
  expect(screen.getByRole('note').textContent).toContain('Criar o plano de ação deles fecha 50% do total.');
});
