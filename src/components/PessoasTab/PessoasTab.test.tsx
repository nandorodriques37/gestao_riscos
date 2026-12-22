// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Iniciativa, Objetivo, Pessoa, StoredTask } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { PessoasTab } from './PessoasTab';

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-10T12:00:00')); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

let seq = 0;
const pessoa = (nome: string, o: Partial<Pessoa> = {}): Pessoa => ({
  id: `p-${nome}`, nome, papel: '', area: '', dias_projeto_mes: null, ativo: true, version: 1, updated_at: '', ...o,
});
const iniciativa = (dono: Pessoa | null, status: Iniciativa['status'] = 'em_execucao', o: Partial<Iniciativa> = {}): Iniciativa => ({
  id: `i${++seq}`, objetivo_id: 'o1', kr_id: null, nome: `Ini ${seq}`, descricao: '', vetor: 'evitar_perda', fonte: 'risco',
  dono_id: dono?.id ?? null, recurso: '', esforco: null, impacto2: null, gravidade: null, esforco_dias: null,
  impacto_rs: null, confianca_impacto: '', inicio: null, fim_plano_original: null, fim_plano_atual: null, fim_real: null, motivo_replanejamento: '',
  status, resultado: '', obs: '', version: 1, updated_at: '', ...o,
});
/** Esforço que cai inteiro no mês de hoje. */
const comCarga = (dono: Pessoa, dias: number) => iniciativa(dono, 'aprovada', { esforco_dias: dias, inicio: '2026-12-01', fim_plano_atual: '2026-12-28' });
const tarefa = (dono: Pessoa, fila: StoredTask['fila'], status = 'A fazer'): StoredTask => ({
  id: `t${++seq}`, version: 1, tipo: '', tarefa: 'x', status, fila, dono_id: dono.id, prazo: null, risco_id: null, triagem: '',
} as unknown as StoredTask);

function montar(pessoas: Pessoa[], iniciativas: Iniciativa[], tarefas: StoredTask[] = [], objetivos: Objetivo[] = []) {
  const onIrPara = vi.fn();
  const pf = {
    portfolio: { pessoas, objetivos, krs: [], medicoes: [], iniciativas, marcos: [], acoes_risco: [] },
    loading: false, error: null, clearError: vi.fn(), createEntidade: vi.fn(), patchEntidade: vi.fn(async () => true),
    deleteEntidade: vi.fn(), mesclarPessoas: vi.fn(),
  } as unknown as UsePortfolio;
  render(<PessoasTab pf={pf} tarefas={tarefas} onIrPara={onIrPara} />);
  return { onIrPara };
}

const lista = () => screen.getByRole('region', { name: 'Carga por pessoa' });
const linhaDe = (nome: string) => screen.getByRole('button', { name: `Editar ${nome}` }).closest('li')!;
const nomes = () => within(lista()).getAllByRole('button', { name: /^Editar / }).map(b => b.textContent);
const fichaDe = async (nome: string) => expect(await screen.findByDisplayValue(nome)).toBeTruthy();

const joao = pessoa('João Fernando');
const kauan = pessoa('Kauan');
const lis = pessoa('Lis');
const joel = pessoa('Joel');

describe('quem é dono das iniciativas ativas', () => {
  it('o título afirma a concentração e a barra escreve nome e número', () => {
    montar([joao, kauan, lis, joel], [
      ...Array.from({ length: 3 }, () => iniciativa(joao)), iniciativa(kauan), iniciativa(null, 'aprovada'), iniciativa(joao, 'concluida'),
    ]);
    expect(document.querySelector('.page-title')?.textContent).toBe('João Fernando responde por 3 das 5 iniciativas ativas');
    expect(document.querySelector('.page-title em')?.textContent).toBe('3 das 5');
    expect(screen.getByRole('heading', { level: 2, name: /Quem é dono das 5 iniciativas ativas/ })).toBeTruthy();
    const barra = screen.getByRole('img', { name: 'João Fernando: 3; Kauan: 1; Sem dono: 1' });
    expect([...barra.children].map(f => f.textContent)).toEqual(['3João Fernando', '1Kauan', '1Sem dono']);
    // O que acontece se a pessoa sair é legenda da barra, não a faixa da aba.
    const legenda = screen.getByText(/do portfólio ativo para junto/);
    expect(legenda.textContent).toContain('60%');
    expect(legenda.closest('.concentracao')).toBeTruthy();
  });

  it('só a fatia que não tem largura para o nome pede a legenda', () => {
    montar([joao, kauan, lis], [...Array.from({ length: 18 }, () => iniciativa(joao)), iniciativa(kauan), iniciativa(kauan), iniciativa(lis)]);
    const miudas = [...document.querySelectorAll('.concentracao-legenda li[data-miuda]')].map(li => li.textContent);
    expect(miudas).toEqual(['Kauan2', 'Lis1']);
  });

  it('com uma iniciativa só, o título diz isso', () => {
    montar([joao], [iniciativa(joao)]);
    expect(document.querySelector('.page-title')?.textContent).toBe('João Fernando responde pela única iniciativa ativa');
  });

  it('excluir a ficha diz por quantos itens a pessoa responde', async () => {
    montar([joao, kauan], [iniciativa(joao), iniciativa(joao)], [tarefa(joao, 'agora')]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar João Fernando' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    const aviso = await screen.findByRole('dialog', { name: 'Excluir João Fernando?' });
    expect(aviso.textContent).toContain('João Fernando responde por 3 itens (0 objetivos, 2 iniciativas, 1 tarefa ou ação)');
  });

  it('sem concentração, o título não fica em alarme', () => {
    montar([joao, kauan, lis], [iniciativa(joao), iniciativa(kauan), iniciativa(lis)]);
    expect(document.querySelector('.page-title')?.textContent).toContain('responde por 1 das 3 iniciativas ativas');
    expect(document.querySelector('.page-title em')).toBeNull();
  });

  it('sem dono em nenhuma iniciativa, usa a reserva', () => {
    montar([joao], [iniciativa(null), iniciativa(null)]);
    expect(document.querySelector('.page-title')?.textContent).toBe('Nenhuma das 2 iniciativas ativas tem dono');
  });
});

describe('a lista', () => {
  it('quem carrega mais vem primeiro, sem faixa de indicadores por cima', () => {
    montar([joel, kauan, joao, lis], [comCarga(kauan, 25), comCarga(joao, 60), iniciativa(lis)], [tarefa(joel, 'depois')]);
    expect(nomes()).toEqual(['João Fernando', 'Kauan', 'Lis', 'Joel']);
    expect(document.querySelector('.kpi-strip')).toBeNull();
    expect(document.querySelectorAll('.rol-colunas')).toHaveLength(1);
  });

  it('o nome e o resto da linha abrem a ficha', async () => {
    montar([joao, kauan], [comCarga(joao, 60), iniciativa(kauan)]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar Kauan' }));
    await fichaDe('Kauan');
    cleanup();
    montar([joao, kauan], [comCarga(joao, 60), iniciativa(kauan)]);
    fireEvent.click(linhaDe('João Fernando'));
    await fichaDe('João Fernando');
  });

  it('cada número leva às linhas que ele conta, sem abrir a ficha', () => {
    const { onIrPara } = montar([joao, kauan], [iniciativa(joao), iniciativa(joao, 'pausada'), iniciativa(joao, 'concluida')], [tarefa(joao, 'depois'), tarefa(kauan, 'agora')]);
    fireEvent.click(within(linhaDe('João Fernando')).getByRole('button', { name: '2 iniciativas' }));
    expect(onIrPara).toHaveBeenLastCalledWith('iniciativas', 'iniciativas_de:p-João Fernando');
    fireEvent.click(within(linhaDe('João Fernando')).getByRole('button', { name: '1 tarefa' }));
    expect(onIrPara).toHaveBeenLastCalledWith('tarefas', 'tarefas_de:p-João Fernando');
    expect(screen.queryByRole('dialog')).toBeNull();
    // Zero não leva a lista nenhuma.
    expect(within(linhaDe('Kauan')).queryByRole('button', { name: /iniciativa/ })).toBeNull();
    expect(linhaDe('Kauan').textContent).toContain('0 iniciativas');
  });

  it('acima do limite em execução é alerta escrito', () => {
    montar([joao, kauan], [iniciativa(joao), iniciativa(joao), iniciativa(joao), iniciativa(kauan)]);
    const execucao = (nome: string) => within(linhaDe(nome)).getByText(/em execução/);
    expect(execucao('João Fernando').textContent).toBe('3 em execução, limite 2');
    expect(execucao('João Fernando').dataset.alerta).toBe('true');
    expect(execucao('Kauan').textContent).toBe('1 em execução');
    expect(execucao('Kauan').dataset.alerta).toBeUndefined();
  });

  it('mostra as vagas do Agora e "cheio" no limite', () => {
    montar([joao, kauan], [iniciativa(joao), iniciativa(kauan)], [
      tarefa(joao, 'agora'), tarefa(joao, 'agora'), tarefa(joao, 'agora'), tarefa(kauan, 'agora'), tarefa(kauan, 'agora', 'Concluída'),
    ]);
    expect(within(linhaDe('João Fernando')).getByText('cheio')).toBeTruthy();
    expect(within(linhaDe('Kauan')).getByText('1/3')).toBeTruthy();
  });

  it('sob o nome, o papel e por quantos objetivos responde', () => {
    montar([pessoa('Ana', { papel: 'Coordenação', area: 'S&OP' }), joao], [iniciativa(joao)], [], [
      { id: 'o1', dono_id: 'p-Ana' }, { id: 'o2', dono_id: 'p-Ana' },
    ] as Objetivo[]);
    expect(linhaDe('Ana').querySelector('small')!.textContent).toBe('Coordenação · responde por 2 objetivos');
    expect(within(linhaDe('João Fernando')).queryByText(/objetivo/)).toBeNull();
  });

  it('recolhe quem não tem iniciativa nem tarefa e abre com "ver"', () => {
    montar([joao, kauan, lis, joel], [iniciativa(joao)], [tarefa(kauan, 'proximo')]);
    expect(nomes()).toEqual(['João Fernando', 'Kauan']);
    const aviso = screen.getByText(/2 pessoas sem iniciativa nem tarefa aberta/);
    expect(aviso.textContent).toContain('Joel, Lis');
    fireEvent.click(within(aviso).getByRole('button', { name: 'ver' }));
    expect(nomes()).toEqual(['João Fernando', 'Kauan', 'Joel', 'Lis']);
  });

  it('"Mostrar inativos" só existe quando há inativos', () => {
    montar([joao, pessoa('Saiu', { ativo: false })], [iniciativa(joao)]);
    expect(nomes()).toEqual(['João Fernando']);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar inativos · 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'ver' }));
    expect(linhaDe('Saiu').textContent).toContain('inativa');
    expect(screen.getByRole('button', { name: 'Ocultar inativos' })).toBeTruthy();
    cleanup();
    montar([joao], [iniciativa(joao)]);
    expect(screen.queryByRole('button', { name: /inativos/ })).toBeNull();
    expect(screen.getByRole('button', { name: '+ Nova pessoa' })).toBeTruthy();
  });

  it('o que falta preencher fica no pé, numa linha', () => {
    montar([joao, kauan, pessoa('Ana', { dias_projeto_mes: 10, area: 'S&OP' })], [iniciativa(joao)]);
    const p = screen.getByLabelText('Faltam dados');
    expect(p.dataset.linha).toBe('true');
    expect(lista().compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(p).getByText('Capacidade mensal').parentElement?.textContent).toContain('1/3');
    expect(within(p).getByText('Área').parentElement?.textContent).toContain('1/3');
    expect(within(p).getByText('Esforço da iniciativa').parentElement?.textContent).toContain('0/1');
  });
});

describe('a carga do mês', () => {
  const barra = (nome: string) => linhaDe(nome).querySelector<HTMLElement>('.pessoa-barra')!;
  const cargaDe = (nome: string) => linhaDe(nome).querySelector('.pessoa-carga')!.textContent;

  it('todas as barras na mesma escala: metade dos dias, metade da barra', () => {
    montar([joao, kauan, pessoa('Ana', { dias_projeto_mes: 20 })], [comCarga(joao, 60), comCarga(kauan, 30), comCarga(pessoa('Ana'), 15)]);
    expect(barra('João Fernando').style.width).toBe('100%');
    expect(barra('Kauan').style.width).toBe('50%');
    expect(barra('Ana').style.width).toBe('25%');
    const teto = linhaDe('Ana').querySelector<HTMLElement>('.pessoa-teto')!;
    expect(parseFloat(teto.style.left)).toBeCloseTo(33.3, 1);
    expect(linhaDe('Kauan').querySelector('.pessoa-teto')).toBeNull();
  });

  it('com teto diz de quanto; sem ele, o botão abre a ficha já no campo', async () => {
    montar([joao, pessoa('Ana', { dias_projeto_mes: 20 })], [comCarga(joao, 60.4), comCarga(pessoa('Ana'), 35)]);
    expect(cargaDe('Ana')).toBe('35,0 d de 20');
    expect(barra('Ana').dataset.acima).toBe('true');
    expect(cargaDe('João Fernando')).toBe('60,4 ddeclarar teto');
    expect(barra('João Fernando').dataset.acima).toBeUndefined();
    fireEvent.click(within(linhaDe('João Fernando')).getByRole('button', { name: 'declarar teto de João Fernando' }));
    await fichaDe('João Fernando');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Capacidade de projeto')));
  });

  it('sem carga medida, a linha diz por quê e leva a quem resolve', () => {
    const { onIrPara } = montar([joao, kauan, pessoa('Ana', { dias_projeto_mes: 20 }), pessoa('Bia', { dias_projeto_mes: 20 })], [
      iniciativa(joao), iniciativa(pessoa('Bia')),
    ], [tarefa(kauan, 'depois'), tarefa(pessoa('Ana'), 'depois')]);
    // O motivo vale mais que o teto vazio, e que uma barra em zero.
    expect(cargaDe('Bia')).toBe('falta esforço ou data na iniciativa');
    fireEvent.click(within(linhaDe('João Fernando')).getByRole('button', { name: 'falta esforço ou data na iniciativa' }));
    expect(onIrPara).toHaveBeenLastCalledWith('iniciativas', 'iniciativas_de:p-João Fernando');
    // Sem iniciativa: com teto, a folga é o fato; sem ele, não há o que medir.
    expect(cargaDe('Ana')).toBe('0,0 d de 20');
    expect(cargaDe('Kauan')).toBe('—');
  });

  it('a linha do time só existe com capacidade declarada', () => {
    montar([joao], [comCarga(joao, 60)]);
    expect(screen.queryByText('Time:')).toBeNull();
    cleanup();
    const ana = pessoa('Ana', { dias_projeto_mes: 20 });
    const bia = pessoa('Bia', { dias_projeto_mes: 40 });
    // Quem não declarou teto fica fora dos dois lados da conta.
    montar([ana, bia, joao], [comCarga(ana, 35), comCarga(bia, 10), comCarga(joao, 60)]);
    expect(screen.getByText('Time:').parentElement!.textContent)
      .toBe('Time: 45 d neste mês para 60 d de capacidade declarada, 75% · 1 pessoa acima do teto');
  });
});

describe('faixa "Comece por aqui"', () => {
  const frase = () => screen.getByRole('note').querySelector('.insight-frase')!.textContent;
  const subtitulo = () => document.querySelector('.page-subtitle')!.textContent;

  it('quem tem carga medida e nenhum teto: o botão abre a ficha de quem tem mais, no campo', async () => {
    montar([joao, kauan, lis, joel], [comCarga(joao, 30), comCarga(kauan, 8), comCarga(lis, 4)]);
    expect(frase()).toBe('Comece por aqui: declare a capacidade de João Fernando, Kauan e Lis: têm carga medida e nenhum teto.');
    expect(subtitulo()).toBe('São 30 dias de projeto neste mês, sem capacidade declarada para comparar.');
    fireEvent.click(screen.getByRole('button', { name: 'Declarar capacidade' }));
    await fichaDe('João Fernando');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Capacidade de projeto')));
  });

  it('uma pessoa só, e mais de três', () => {
    montar([joao], [comCarga(joao, 30)]);
    expect(frase()).toBe('Comece por aqui: declare a capacidade de João Fernando: tem carga medida e nenhum teto.');
    cleanup();
    montar([joao, kauan, lis, joel], [comCarga(joao, 30), comCarga(kauan, 8), comCarga(lis, 4), comCarga(joel, 2)]);
    expect(frase()).toBe('Comece por aqui: declare a capacidade de João Fernando, Kauan e mais 2 pessoas: têm carga medida e nenhum teto.');
  });

  it('sobrecarga vem antes de teto que falta, e o botão abre as iniciativas de quem passou', () => {
    const ana = pessoa('Ana', { dias_projeto_mes: 20 });
    // Bia carrega mais dias, mas Ana está mais longe do próprio teto.
    const bia = pessoa('Bia', { dias_projeto_mes: 40 });
    const { onIrPara } = montar([ana, bia, kauan], [comCarga(ana, 35), comCarga(bia, 44), comCarga(kauan, 8)]);
    expect(frase()).toBe('Comece por aqui: alivie Ana: são 35 dias neste mês para 20 de capacidade, 75% acima.');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir iniciativas' }));
    expect(onIrPara).toHaveBeenLastCalledWith('iniciativas', 'iniciativas_de:p-Ana');
  });

  it('o subtítulo compara com a capacidade de quem o título cita', () => {
    const ana = pessoa('Ana', { dias_projeto_mes: 20 });
    montar([ana], [comCarga(ana, 35)]);
    expect(subtitulo()).toBe('São 35 dias de projeto neste mês, para 20 de capacidade.');
  });

  it('sem carga medida não há o que recomendar', () => {
    montar([joao, kauan], [iniciativa(joao)]);
    expect(screen.queryByRole('note')).toBeNull();
    expect(subtitulo()).toBe('Sem esforço e datas que cubram este mês, a carga não pode ser medida.');
  });
});
