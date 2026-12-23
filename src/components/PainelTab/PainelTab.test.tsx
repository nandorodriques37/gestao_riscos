// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { AcaoRisco, Iniciativa, Kr, Marco, Medicao, Objetivo, PortfolioBundle, StoredRiskRecord, StoredTask } from '../../types';
import { buscarAuditoria } from '../../lib/auditoriaApi';
import { baixarBackup } from '../../lib/portfolioCsv';
import { PainelTab } from './PainelTab';

// A atividade recente lê o servidor; aqui ela não é o assunto.
vi.mock('../../lib/auditoriaApi', () => ({ buscarAuditoria: vi.fn(async () => []) }));
vi.mock('../../lib/portfolioCsv', () => ({ baixarBackup: vi.fn(async () => {}), baixarPortfolioCSV: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T12:00:00'));
  vi.mocked(buscarAuditoria).mockClear();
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
const iniciativa = (id: string, i: Partial<Iniciativa> = {}): Iniciativa => ({
  id, nome: `Iniciativa ${id}`, objetivo_id: 'o', dono_id: 'p', fonte: 'risco', vetor: 'evitar_perda',
  status: 'em_execucao', impacto_rs: null, updated_at: '2026-12-20T12:00:00Z', version: 1, ...i,
} as unknown as Iniciativa);
const marco = (id: string, iniciativa_id: string, m: Partial<Marco> = {}): Marco => ({
  id, iniciativa_id, nome: `Marco ${id}`, status: 'previsto', data_plano_original: '2027-02-01',
  data_plano_atual: null, data_real: null, updated_at: '2026-12-20T12:00:00Z', version: 1, ...m,
} as unknown as Marco);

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

function montar({ tarefas = [], records = riscos, ...portfolio }: Partial<PortfolioBundle> & {
  tarefas?: StoredTask[]; records?: StoredRiskRecord[];
} = {}) {
  const pf = {
    portfolio: {
      objetivos, iniciativas: [], krs: [], medicoes: [], marcos: [], acoes_risco: acoes,
      pessoas: [{ id: 'p', nome: 'Ana', ativo: true, dias_projeto_mes: 10 }], ...portfolio,
    },
    loading: false,
  } as unknown as UsePortfolio;
  const onIrPara = vi.fn();
  render(<PainelTab records={records} pf={pf} tarefas={tarefas} onIrPara={onIrPara} />);
  return { onIrPara };
}

const lacunas = () => [...document.querySelectorAll('.quebra-linha')].map(l => ({
  titulo: l.querySelector('.quebra-titulo')?.textContent,
  n: Number(l.querySelector('.quebra-n')?.textContent),
}));
/** Os números do alto, como se leem: rótulo, cifra e apoio. */
const numeros = () => [...document.querySelectorAll('.kpi-card')].map(k => [
  k.querySelector('.kpi-label')?.textContent, k.querySelector('.kpi-value')?.textContent, k.querySelector('.kpi-value-sub')?.textContent,
].filter(Boolean).join(' | '));

describe('Onde a cadeia quebra', () => {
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
    montar({ tarefas: [tarefa('x')] });
    expect(lacunas().slice(2).map(l => l.titulo)).toEqual([
      'Objetivo ativo sem iniciativa ativa', 'Tarefa ou ação aberta sem dono',
    ]);
  });

  it('a linha inteira leva ao recorte do elo, diz quantos abre e guarda a explicação na dica', () => {
    const { onIrPara } = montar();
    // A faixa "Comece por aqui" repete o botão do maior elo; aqui o assunto é a lista.
    const lista = within(screen.getByRole('region', { name: 'Onde a cadeia quebra' }));
    const linha = lista.getByRole('button', { name: /Risco aberto sem tratamento 3 Abrir os 3/ });
    fireEvent.click(linha);
    expect(onIrPara).toHaveBeenLastCalledWith('registro', 'risco_sem_tratamento');
    expect(linha.title).not.toBe('');
    fireEvent.click(lista.getByRole('button', { name: /Abrir os 2/ }));
    expect(onIrPara).toHaveBeenLastCalledWith('registro', 'risco_sem_objetivo');
    fireEvent.click(lista.getByRole('button', { name: /Abrir o objetivo/ }));
    expect(onIrPara).toHaveBeenLastCalledWith('objetivos', 'objetivo_sem_iniciativa');
  });

  it('sem elo solto, diz o que está em ordem em vez de uma lista vazia', () => {
    montar({
      records: [], acoes_risco: [], iniciativas: [iniciativa('i')], marcos: [marco('m', 'i')],
    });
    expect(lacunas()).toEqual([]);
    expect(screen.getByRole('region', { name: 'Onde a cadeia quebra' }).textContent)
      .toContain('Nada solto: todo objetivo tem iniciativa, toda iniciativa tem marco');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('no celular a cadeia é uma lista curta: a camada, quantos são e quantos estão soltos', () => {
    const { onIrPara } = montar({ tarefas: [tarefa('x')] });
    const curta = [...document.querySelectorAll('.cadeia-curta-linha')] as HTMLButtonElement[];
    expect(curta.map(l => l.textContent)).toEqual([
      'Objetivos 1 1 solto', 'Iniciativas 0 nenhum solto', 'Riscos 5 5 soltos', 'Tarefas e ações 1 1 solto',
    ]);
    fireEvent.click(curta[2]);
    expect(onIrPara).toHaveBeenLastCalledWith('registro');
  });
});

describe('os números do alto', () => {
  it('número sem dado não ocupa lugar: a falta fica em "Faltam dados"', () => {
    montar();
    // A linha em branco com ação concluída não é risco, e não entra na conta.
    expect(numeros()).toEqual(['Risco pronto para fechar | 1']);
    const painel = screen.getByRole('complementary', { name: 'Faltam dados' });
    expect(within(painel).getByRole('button', { name: /Exposição em R\$/ }).textContent).toContain('0/5');
  });

  it('o valor em R$ volta com o primeiro preenchido, e diz sobre quantos ele fala', () => {
    montar({
      iniciativas: [iniciativa('i', { impacto_rs: 1_200_000 }), iniciativa('j')],
      records: [risco('s1', { exposicao_rs: 300_000 }), risco('s2')],
    });
    expect(numeros()).toContain('Valor em jogo | R$ 1,2 mi | 1 de 2 com valor');
    expect(numeros()).toContain('Exposição aberta | R$ 300 mil | 1 de 2 com valor');
  });

  it('marcos no prazo: a parte do total, com a régua e os replanejados na dica', () => {
    const { onIrPara } = montar({
      iniciativas: [iniciativa('i')],
      marcos: [
        marco('1', 'i', { status: 'entregue', data_plano_original: '2026-11-10', data_real: '2026-11-09' }),
        marco('2', 'i', { data_plano_original: '2026-12-01', data_plano_atual: '2026-12-31' }),
      ],
    });
    expect(numeros()).toContain('Marcos no prazo | 50% | 1 de 2');
    const tile = screen.getByRole('button', { name: /Marcos no prazo/ });
    expect(tile.title).toBe('Medidos contra a data original. 1 replanejado, +30 dias em média.');
    // Abaixo de 70% é fora do prazo: o número leva a cor de alerta.
    expect(tile.dataset.accent).toBe('critico');
    fireEvent.click(tile);
    expect(onIrPara).toHaveBeenLastCalledWith('iniciativas');
  });

  it('paradas e quem passou do limite levam a quem resolve', () => {
    const parada = { updated_at: '2026-10-01T12:00:00Z' };
    const { onIrPara } = montar({ iniciativas: [iniciativa('i', parada), iniciativa('j', parada), iniciativa('k')] });
    expect(numeros()).toContain('Iniciativas paradas | 2 | há 30+ dias');
    fireEvent.click(screen.getByRole('button', { name: /Iniciativas paradas/ }));
    expect(onIrPara).toHaveBeenLastCalledWith('iniciativas', 'iniciativa_parada');

    expect(numeros()).toContain('Iniciativas com Ana | 3 | o limite é 2');
    fireEvent.click(screen.getByRole('button', { name: /Iniciativas com Ana/ }));
    expect(onIrPara).toHaveBeenLastCalledWith('pessoas');
  });

  it('dentro do limite não há alarme, e iniciativa sem dono não vira nome de pessoa', () => {
    montar({ iniciativas: [iniciativa('i', { dono_id: null })] });
    expect(numeros()).toContain('Iniciativa sem dono | 1 | em execução');
    expect((screen.getByRole('button', { name: /Iniciativa sem dono/ }) as HTMLElement).dataset.accent).not.toBe('critico');
  });

  it('o que espera uma decisão abre onde ela se toma: a Fila e o Plano', () => {
    const { onIrPara } = montar({
      krs: [{ id: 'k', objetivo_id: 'o', titulo: 'Ruptura', baseline: 10, meta: 5, version: 1 }] as Kr[],
      medicoes: [{ id: 'l', objetivo_id: 'o', kr_id: 'k', valor: 5, data: '2026-12-01', version: 1 }] as Medicao[],
    });
    fireEvent.click(screen.getByRole('button', { name: /Risco pronto para fechar/ }));
    expect(onIrPara).toHaveBeenLastCalledWith('registro', undefined, 'fila');
    fireEvent.click(screen.getByRole('button', { name: /Objetivo pronto para atingir/ }));
    expect(onIrPara).toHaveBeenLastCalledWith('objetivos');
  });

  it('sem nenhum número a faixa não aparece vazia', () => {
    montar({ records: [], acoes_risco: [] });
    expect(document.querySelector('.kpi-strip')).toBeNull();
  });
});

describe('o que quase não se lê nasce recolhido', () => {
  it('a atividade recente só pede o histórico ao servidor quando alguém abre', () => {
    montar();
    const botao = screen.getByRole('button', { name: 'Atividade recente' });
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    expect(buscarAuditoria).not.toHaveBeenCalled();
    fireEvent.click(botao);
    expect(buscarAuditoria).toHaveBeenCalled();
  });

  it('origem e vetor: o resumo diz as origens; aberta, a tabela cruza as duas', () => {
    montar({
      iniciativas: [iniciativa('i'), iniciativa('j'), iniciativa('k', { fonte: 'gap_kpi', vetor: 'criar_ganho' })],
    });
    const secao = screen.getByRole('button', { name: 'Origem e vetor das iniciativas' }).closest('section')!;
    expect(secao.textContent).toContain('Risco mapeado 2 · Gap de KPI 1');
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(within(secao).getByRole('button'));
    const linhas = within(secao).getAllByRole('row').map(l => [...l.children].map(c => c.textContent));
    expect(linhas).toEqual([
      ['Origem', 'Evitar perda', 'Criar ganho', 'Total'],
      ['Risco mapeado', '2', '0', '2'],
      ['Gap de KPI', '0', '1', '1'],
      ['Total', '2', '1', '3'],
    ]);
  });
});

it('"Faltam dados" de risco abre a Tabela, onde o campo se preenche', () => {
  const { onIrPara } = montar();
  const painel = screen.getByRole('complementary', { name: 'Faltam dados' });
  fireEvent.click(within(painel).getByRole('button', { name: /Exposição em R\$/ }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', undefined, 'tabela');
});

it('"Comece por aqui" começa com verbo, diz quanto do total fecha e termina no botão que leva lá', () => {
  const { onIrPara } = montar();
  const faixa = screen.getByRole('note');
  expect(faixa.textContent).toContain('crie o plano de ação de 3 riscos abertos; hoje nenhum tem tratamento. Fecha 50% dos elos.');
  fireEvent.click(within(faixa).getByRole('button', { name: 'Abrir os 3' }));
  expect(onIrPara).toHaveBeenLastCalledWith('registro', 'risco_sem_tratamento');
});

it('a faixa vem logo abaixo do cabeçalho, antes dos números', () => {
  montar();
  expect(document.querySelector('.page-bar')!.nextElementSibling).toBe(screen.getByRole('note'));
});

it('imprimir, CSV e backup ficam no menu "Exportar" do cabeçalho', async () => {
  montar();
  fireEvent.click(screen.getByRole('button', { name: 'Exportar' }));
  const itens = screen.getAllByRole('menuitem');
  expect(itens.map(i => i.textContent)).toEqual(['Imprimir', '↓ CSV do portfólio', '↓ Backup completo']);
  // Sem iniciativa não há linha para o CSV.
  expect((itens[1] as HTMLButtonElement).disabled).toBe(true);

  let terminar!: () => void;
  vi.mocked(baixarBackup).mockImplementationOnce(() => new Promise<void>(r => { terminar = r; }));
  fireEvent.click(itens[2]);
  expect(screen.getByRole('button', { name: 'Gerando backup…' })).toBeTruthy();
  terminar();
  expect(await screen.findByRole('button', { name: 'Exportar' })).toBeTruthy();
});
