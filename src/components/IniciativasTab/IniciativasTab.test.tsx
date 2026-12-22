// @vitest-environment jsdom
import { useState, type ContextType } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IniciativasTab } from './IniciativasTab';
import { LugarDasAcoes } from '../common/AcoesNoTopo';
import { RecorteContext } from '../common/recorte';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { Iniciativa, Kr, Marco } from '../../types';
import { proximoMarco, comecePorAqui } from './iniciativasUi';
import { formaDoMarco } from '../../lib/marcos';
vi.mock('../common/Historico', () => ({ Historico: () => null }));
beforeEach(() => { sessionStorage.clear(); vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const iniciativas = [
  { id: 'a', nome: 'Reformular BI de rupturas', objetivo_id: 'o', dono_id: 'p', fonte: 'risco', status: 'em_execucao' },
  { id: 'b', nome: 'Rever pedidos', objetivo_id: 'o', dono_id: 'p', fonte: 'risco', status: 'concluida' },
] as Iniciativa[];
const pf = { portfolio: { iniciativas, objetivos: [{ id: 'o', descricao: 'Disponibilidade' }], pessoas: [{ id: 'p', nome: 'Ana' }], marcos: [], acoes_risco: [], krs: [], medicoes: [] }, loading: false } as unknown as UsePortfolio;
function Harness({ recorte }: { recorte?: Set<string> }) {
  const [id, setId] = useState<string | null>(null);
  return <IniciativasTab riscos={[]} pf={pf} selecionada={id} onSelecionar={setId} onAbrirRisco={vi.fn()} onIrPara={vi.fn()} idsDoRecorte={recorte} />;
}
it('abre detalhe exclusivo e volta preservando busca e foco', () => {
  render(<Harness />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Buscar iniciativas' }), { target: { value: 'rupturas' } });
  fireEvent.click(screen.getByRole('button', { name: 'Reformular BI de rupturas' }));
  expect(screen.queryByRole('textbox', { name: 'Buscar iniciativas' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Detalhe da iniciativa' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '← Voltar ao portfólio' }));
  expect((screen.getByRole('textbox', { name: 'Buscar iniciativas' }) as HTMLInputElement).value).toBe('rupturas');
  expect(screen.queryByRole('button', { name: 'Rever pedidos' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reformular BI de rupturas' }));
});
it('o que falta preencher fica no pé, numa linha, e não promete botão que não tem', () => {
  render(<Harness />);
  const painel = screen.getByRole('complementary', { name: 'Faltam dados' });
  const lista = screen.getByRole('region', { name: 'Portfólio de iniciativas' });
  expect(lista.compareDocumentPosition(painel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(painel.dataset.linha).toBe('true');
  expect(painel.querySelectorAll('.faltam-dados-lista button')).toHaveLength(0);
  expect(painel.textContent).not.toContain('leva a quem preenche');
  // As contagens do topo já estão no título, nas visões e nos grupos.
  expect(document.querySelector('.kpi-strip')).toBeNull();
});
it('busca respeita também o recorte vindo do painel', () => {
  render(<Harness recorte={new Set(['a'])} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Buscar iniciativas' }), { target: { value: 'pedidos' } });
  expect(screen.getByText('Nenhuma iniciativa com esses filtros')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Rever pedidos' })).toBeNull();
});
it('o grupo recolhe pela faixa, e continua recolhido ao voltar à aba', () => {
  const { unmount } = render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Disponibilidade', expanded: true }));
  expect(screen.queryByRole('button', { name: 'Reformular BI de rupturas' })).toBeNull();
  unmount();
  render(<Harness />);
  expect(screen.getByRole('button', { name: 'Disponibilidade', expanded: false })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Reformular BI de rupturas' })).toBeNull();
});
it('próximo marco exclui entregues e cancelados e usa plano atual antes do original', () => {
  const marcos = [
    { id: '1', iniciativa_id: 'a', nome: 'Entregue', status: 'entregue', data_plano_original: '2020-01-01' },
    { id: '2', iniciativa_id: 'a', nome: 'Replanejado', status: 'previsto', data_plano_original: '2020-01-01', data_plano_atual: '2027-01-01' },
    { id: '3', iniciativa_id: 'a', nome: 'Vencido', status: 'previsto', data_plano_original: '2025-01-01' },
    { id: '4', iniciativa_id: 'a', nome: 'Cancelado', status: 'cancelado', data_plano_original: '2019-01-01' },
  ] as Marco[];
  expect(proximoMarco(marcos, 'a')?.id).toBe('3');
  expect(proximoMarco(marcos, 'b')).toBeUndefined();
});

it('forma do marco: atrasado vence, o próximo pendente é em curso', () => {
  const m = (o: Partial<Marco>) => ({ id: 'x', iniciativa_id: 'a', nome: 'm', status: 'previsto', data_plano_original: '2999-01-01', ...o }) as Marco;
  expect(formaDoMarco(m({ status: 'entregue' }), '2026-12-12', 'x')).toBe('entregue');
  expect(formaDoMarco(m({}), '2026-12-12', 'x')).toBe('em_curso');
  expect(formaDoMarco(m({}), '2026-12-12', 'outro')).toBe('previsto');
  expect(formaDoMarco(m({ data_plano_original: '2020-01-01' }), '2026-12-12', 'x')).toBe('atrasado');
});
it('comece por aqui: fim vencido primeiro, depois marco vencido, sem marco e sem data', () => {
  const base = { iniciativas, vencidas: [], hoje: '2026-12-12' };
  const venc = { id: 'v', iniciativa_id: 'a', nome: 'Vencido', status: 'previsto', data_plano_original: '2026-12-02' } as Marco;
  const r = comecePorAqui({ ...base, marcos: [venc], atrasadas: [iniciativas[0]], semMarco: [iniciativas[1]] });
  expect(r).toMatchObject({ kind: 'marco_vencido', dias: 10 });
  expect(comecePorAqui({ ...base, vencidas: [iniciativas[0]], marcos: [venc], atrasadas: [iniciativas[0]], semMarco: [] }))
    .toMatchObject({ kind: 'fim_vencido', iniciativas: [iniciativas[0]] });
  expect(comecePorAqui({ ...base, marcos: [], atrasadas: [], semMarco: [iniciativas[1]] })).toMatchObject({ kind: 'sem_marco' });
  const semData = { id: 's', iniciativa_id: 'a', nome: 'S', status: 'previsto' } as Marco;
  expect(comecePorAqui({ ...base, marcos: [semData], atrasadas: [], semMarco: [] })).toMatchObject({ kind: 'sem_data' });
  // Nada vencido e nada em branco: não há o que recomendar, e a faixa some.
  const prox = { id: 'p', iniciativa_id: 'a', nome: 'P', status: 'previsto', data_plano_original: '2027-01-01' } as Marco;
  expect(comecePorAqui({ ...base, marcos: [prox], atrasadas: [], semMarco: [] })).toBeNull();
});
it('marco sem data oferece "definir data" na linha e abre o modal do marco', () => {
  const comMarco = { ...pf, portfolio: { ...pf.portfolio, marcos: [{ id: 'm1', iniciativa_id: 'a', nome: 'Entrega X', status: 'previsto', data_plano_original: null, data_plano_atual: null, version: 1 }] } } as unknown as UsePortfolio;
  render(<IniciativasTab riscos={[]} pf={comMarco} selecionada={null} onSelecionar={vi.fn()} onAbrirRisco={vi.fn()} onIrPara={vi.fn()} />);
  const links = screen.getAllByRole('button', { name: /definir data/ });
  fireEvent.click(links[0]);
  expect(screen.getByRole('dialog')).toBeTruthy();
});

describe('Lote 4: visões, KR que move e replanejar em lote', () => {
  // Relógio parado só no Date: o fim vencido depende do dia.
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-20T12:00:00')); });
  afterEach(() => { vi.useRealTimers(); });

  const krs = [{ id: 'k1', objetivo_id: 'o', titulo: 'Ruptura', version: 1 }] as Kr[];
  const lote = [
    { id: 'x', nome: 'Vencida com KR', objetivo_id: 'o', kr_id: 'k1', dono_id: 'p', fonte: 'risco', status: 'em_execucao', fim_plano_original: '2026-12-18', fim_plano_atual: null, version: 3 },
    { id: 'y', nome: 'Vencida sem KR', objetivo_id: 'o', kr_id: null, dono_id: 'p', fonte: 'risco', status: 'em_execucao', fim_plano_original: '2026-11-01', fim_plano_atual: '2026-12-01', version: 7 },
    { id: 'z', nome: 'No prazo', objetivo_id: 'o', kr_id: null, dono_id: 'p', fonte: 'risco', status: 'backlog', fim_plano_original: '2027-03-01', fim_plano_atual: null, version: 1 },
  ] as Iniciativa[];
  const marcos = [{ id: 'm1', iniciativa_id: 'x', nome: 'Piloto', status: 'previsto', data_plano_original: '2026-12-10', data_plano_atual: null, version: 2 }] as Marco[];

  function montar(recorte: ContextType<typeof RecorteContext> = null, iniciativas = lote) {
    const replanejar = vi.fn(async () => true);
    const pfLote = {
      ...pf, replanejar, patchEntidade: vi.fn(async () => true), error: null,
      portfolio: { ...pf.portfolio, objetivos: [{ id: 'o', descricao: 'Disponibilidade', status: 'ativo' }], iniciativas, marcos, krs },
    } as unknown as UsePortfolio;
    render(
      <RecorteContext.Provider value={recorte}>
        <IniciativasTab riscos={[]} pf={pfLote} selecionada={null} onSelecionar={vi.fn()} onAbrirRisco={vi.fn()} onIrPara={vi.fn()} />
      </RecorteContext.Provider>,
    );
    return { replanejar, pfLote };
  }
  const nomes = () => ['Vencida com KR', 'Vencida sem KR', 'No prazo'].filter(n => screen.queryByRole('button', { name: n }));

  it('as visões contam e recortam pela mesma regra', () => {
    montar();
    const visoes = screen.getByRole('group', { name: 'Visões salvas' });
    expect(within(visoes).getByRole('button', { name: /Fim vencido/ }).textContent).toContain('2');
    expect(within(visoes).getByRole('button', { name: /Sem KR/ }).textContent).toContain('2');
    fireEvent.click(within(visoes).getByRole('button', { name: /Fim vencido/ }));
    expect(nomes()).toEqual(['Vencida com KR', 'Vencida sem KR']);
    fireEvent.click(within(visoes).getByRole('button', { name: /Sem KR/ }));
    expect(nomes()).toEqual(['Vencida sem KR', 'No prazo']);
    fireEvent.click(within(visoes).getByRole('button', { name: /^Todas/ }));
    expect(nomes()).toHaveLength(3);
  });

  it('a linha diz o KR que move e o fim vencido, e "escolher" abre o vínculo', () => {
    const { pfLote } = montar();
    expect(screen.getByText('Move KR 1 · Ruptura')).toBeTruthy();
    expect(screen.getByText(/venceu há 2 dias/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Não move KR · escolher →' })[0]);
    const modal = screen.getByRole('dialog', { name: /Escolher o KR/ });
    fireEvent.click(within(modal).getByLabelText(/KR 1 · Ruptura/));
    fireEvent.click(within(modal).getByRole('button', { name: 'Vincular' }));
    expect(pfLote.patchEntidade).toHaveBeenCalledWith('iniciativas', expect.any(String), { kr_id: 'k1', objetivo_id: 'o' }, expect.any(Number));
  });

  it('a faixa pede o replanejamento, logo abaixo do cabeçalho, e a barra não repete o botão', () => {
    montar();
    const faixa = screen.getByRole('note');
    expect(document.querySelector('.page-bar')!.nextElementSibling).toBe(faixa);
    expect(faixa.textContent).toContain('replaneje as 2 iniciativas com o fim vencido: um motivo só, com todas as datas na mesma grade.');
    expect(screen.queryByRole('button', { name: /^Replanejar ·/ })).toBeNull();

    // Recorte: o lote passa a ser outro, e o botão volta à barra com a contagem dele.
    fireEvent.click(within(screen.getByRole('group', { name: 'Visões salvas' })).getByRole('button', { name: /Sem KR/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar · 1' }));
    const modal = screen.getByRole('dialog', { name: 'Replanejar em lote' });
    expect(within(modal).getByRole('checkbox', { name: 'Vencida sem KR' })).toBeTruthy();
    expect(within(modal).queryByRole('checkbox', { name: 'Vencida com KR' })).toBeNull();
  });

  it('com o recorte do Painel no lugar da faixa, o botão do lote volta à barra', () => {
    montar({ texto: 'Iniciativa parada: 2', limpar: vi.fn() });
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByRole('button', { name: 'Replanejar · 2' })).toBeTruthy();
  });

  it('com uma vencida só, a faixa diz qual é e há quanto tempo', () => {
    montar(null, [lote[0], lote[2]]);
    expect(screen.getByRole('note').textContent).toContain('replaneje Vencida com KR: o fim venceu há 2 dias.');
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar' }));
    expect(screen.getByRole('dialog', { name: 'Replanejar em lote' })).toBeTruthy();
  });

  it('replanejar em lote manda só o que mudou, com um motivo', async () => {
    const { replanejar } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar as 2' }));
    const modal = screen.getByRole('dialog', { name: 'Replanejar em lote' });
    const salvar = within(modal).getByRole('button', { name: 'Replanejar' }) as HTMLButtonElement;
    fireEvent.change(within(modal).getByLabelText('Novo fim de Vencida com KR'), { target: { value: '2027-02-28' } });
    fireEvent.change(within(modal).getByLabelText('Nova data de Piloto'), { target: { value: '2027-01-31' } });
    expect(salvar.disabled).toBe(true);
    fireEvent.change(within(modal).getByLabelText('Motivo do replanejamento'), { target: { value: 'Fornecedor atrasou' } });
    expect(salvar.disabled).toBe(false);
    fireEvent.click(salvar);
    await waitFor(() => expect(replanejar).toHaveBeenCalledWith({
      motivo: 'Fornecedor atrasou',
      iniciativas: [{ id: 'x', version: 3, fim_plano_atual: '2027-02-28' }],
      marcos: [{ id: 'm1', version: 2, data_plano_atual: '2027-01-31' }],
    }));
  });

  it('"Mesmo fim" preenche as marcadas e desmarcar tira do lote', async () => {
    const { replanejar } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Replanejar as 2' }));
    const modal = screen.getByRole('dialog', { name: 'Replanejar em lote' });
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Vencida com KR' }));
    fireEvent.change(within(modal).getByLabelText('Mesmo fim para as marcadas'), { target: { value: '2027-03-31' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Aplicar' }));
    fireEvent.change(within(modal).getByLabelText('Motivo do replanejamento'), { target: { value: 'Escopo' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Replanejar' }));
    await waitFor(() => expect(replanejar).toHaveBeenCalledWith({
      motivo: 'Escopo', iniciativas: [{ id: 'y', version: 7, fim_plano_atual: '2027-03-31' }], marcos: [],
    }));
  });
});

describe('a lista', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-20T12:00:00')); });
  afterEach(() => { vi.useRealTimers(); });

  const base = { fonte: 'risco', recurso: 'Supply', kr_id: null, inicio: null, version: 1 };
  const portfolio = {
    objetivos: [{ id: 'o', descricao: 'Disponibilidade', status: 'ativo' }, { id: 'f', descricao: 'Ferramental', status: 'ativo' }],
    krs: [{ id: 'k1', objetivo_id: 'o', titulo: 'Ruptura', version: 1 }],
    pessoas: [{ id: 'p', nome: 'Ana' }, { id: 'q', nome: 'Bia' }],
    marcos: [
      { id: 'm1', iniciativa_id: 'x', nome: 'Piloto', status: 'entregue', data_plano_original: '2026-08-01' },
      { id: 'm2', iniciativa_id: 'x', nome: 'Carga', status: 'previsto', data_plano_original: '2027-02-10' },
    ],
    iniciativas: [
      { ...base, id: 'x', nome: 'Com KR', objetivo_id: 'o', kr_id: 'k1', dono_id: 'p', status: 'em_execucao', esforco: 2, impacto2: 4, gravidade: 4, fim_plano_original: '2027-03-01' },
      { ...base, id: 'y', nome: 'Sem KR nenhum', objetivo_id: 'o', dono_id: 'q', status: 'aprovada', inicio: '2026-10-01', esforco: 4, impacto2: 4, gravidade: 4 },
      { ...base, id: 'z', nome: 'Do ferramental', objetivo_id: 'f', dono_id: 'p', status: 'backlog' },
      { ...base, id: 'c', nome: 'Já entregue', objetivo_id: 'f', dono_id: 'q', status: 'concluida' },
    ],
    acoes_risco: [], medicoes: [],
  };

  function montar(muda: Partial<Record<keyof typeof portfolio, unknown[]>> = {}, props: Partial<Parameters<typeof IniciativasTab>[0]> = {}) {
    const onSelecionar = vi.fn();
    const onIrPara = vi.fn();
    const pfLista = { ...pf, patchEntidade: vi.fn(async () => true), error: null, portfolio: { ...portfolio, ...muda } } as unknown as UsePortfolio;
    render(<IniciativasTab riscos={[]} pf={pfLista} selecionada={null} onSelecionar={onSelecionar} onAbrirRisco={vi.fn()} onIrPara={onIrPara} {...props} />);
    return { onSelecionar, onIrPara };
  }
  const grupo = (name: string) => screen.getByRole('group', { name });
  const nomesEm = (el: HTMLElement) => [...el.querySelectorAll('.rol-abrir')].map(b => b.textContent);
  const linhaDe = (nome: string) => screen.getByRole('button', { name: nome }).closest<HTMLElement>('.ini-linha')!;
  const agrupar = (valor: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Agrupar' }), { target: { value: valor } });

  it('o recorte chega inteiro: o filtro deixado antes sai, e o de agora vale', () => {
    const deAntes = () => {
      sessionStorage.setItem('riskMatrix.session.iniciativas.busca', '"ferramental"');
      sessionStorage.setItem('riskMatrix.session.iniciativas.dono', '"p"');
      sessionStorage.setItem('riskMatrix.session.iniciativas.visao', '"sem_kr"');
    };
    const naTela = () => nomesEm(screen.getByRole('region', { name: 'Portfólio de iniciativas' }));
    deAntes();
    montar();
    expect(naTela()).toEqual(['Do ferramental']);
    cleanup();

    deAntes();
    montar({}, { recorte: 'iniciativas_de:p', idsDoRecorte: new Set(['x', 'y']) });
    expect(naTela().sort()).toEqual(['Com KR', 'Sem KR nenhum']);
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar iniciativas' }), { target: { value: 'nenhum' } });
    expect(naTela()).toEqual(['Sem KR nenhum']);
  });

  it('o subtítulo diz o que anda, o que devia ter começado e quanto já se entregou', () => {
    montar();
    expect(document.querySelector('.page-subtitle')!.textContent).toBe('1 em execução, 1 aprovada com o início vencido, 1 de 2 marcos entregues.');
  });

  it('as encerradas saem dos grupos e esperam recolhidas no fim, dizendo de que objetivo são', () => {
    montar();
    expect(nomesEm(grupo('Ferramental'))).toEqual(['Do ferramental']);
    expect(screen.queryByRole('button', { name: 'Já entregue' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Encerradas', expanded: false }));
    expect(nomesEm(grupo('Encerradas'))).toEqual(['Já entregue']);
    expect(linhaDe('Já entregue').textContent).toContain('Ferramental');
    expect(linhaDe('Do ferramental').textContent).not.toContain('Ferramental');
    // É o último grupo da lista.
    expect(screen.getAllByRole('group').filter(g => g.classList.contains('rol-grupo')).at(-1)).toBe(grupo('Encerradas'));
  });

  it('quando só há encerradas na tela, elas já vêm abertas', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Situação' }), { target: { value: 'concluida' } });
    expect(screen.getByRole('button', { name: 'Já entregue' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Encerradas', expanded: true }));
    expect(screen.queryByRole('button', { name: 'Já entregue' })).toBeNull();
  });

  it('a linha diz a situação, o próximo marco e o fim planejado', () => {
    montar();
    const comKr = linhaDe('Com KR');
    expect(comKr.textContent).toContain('Em execução');
    expect(within(comKr).getByRole('img', { name: '1 de 2 marcos entregues' })).toBeTruthy();
    expect(comKr.textContent).toContain('10/02/27 · Carga');
    expect(comKr.textContent).toContain('01/03/27');
    expect(linhaDe('Sem KR nenhum').textContent).toContain('início era 01/10');
    // Ativa sem marco é elo partido; a que nem foi priorizada ainda pode não ter.
    expect(within(linhaDe('Sem KR nenhum')).getByText('sem marco').dataset.alerta).toBe('true');
    expect(within(linhaDe('Do ferramental')).getByText('sem marco').dataset.alerta).toBeUndefined();
  });

  it('a faixa do objetivo diz a confiança de cada KR; sem KR, leva ao Plano', () => {
    const { onIrPara } = montar();
    expect(grupo('Disponibilidade').querySelector('.faixa-grupo')!.textContent).toMatch(/KR 1\s*Meta vaga/);
    expect(grupo('Ferramental').querySelector('.faixa-grupo')!.textContent).toContain('sem KR');
    fireEvent.click(within(grupo('Ferramental')).getByRole('button', { name: /definir no Plano/ }));
    expect(onIrPara).toHaveBeenCalledWith('objetivos');
  });

  it('a soma do impacto entra na faixa quando alguém preenche o valor', () => {
    montar({ iniciativas: portfolio.iniciativas.map(i => (i.id === 'x' ? { ...i, impacto_rs: 1_400_000 } : i)) });
    expect(grupo('Disponibilidade').querySelector('.faixa-grupo')!.textContent).toContain('R$ 1,4 mi');
    expect(grupo('Ferramental').querySelector('.faixa-grupo')!.textContent).not.toContain('R$');
  });

  it('por recurso, a faixa diz a prioridade média das abertas e a linha, o objetivo', () => {
    montar();
    agrupar('recurso');
    expect(grupo('Supply').querySelector('.faixa-grupo')!.textContent).toContain('prioridade média 5,5');
    expect(linhaDe('Com KR').textContent).toContain('Disponibilidade');
  });

  it('por responsável, a coluna dele sai; nas Encerradas a linha diz de quem é', () => {
    montar();
    expect(linhaDe('Com KR').textContent).toContain('Ana');
    agrupar('dono');
    expect(nomesEm(grupo('Ana'))).toEqual(['Com KR', 'Do ferramental']);
    expect(linhaDe('Com KR').textContent).not.toContain('Ana');
    fireEvent.click(screen.getByRole('button', { name: 'Encerradas' }));
    expect(linhaDe('Já entregue').textContent).toContain('Bia');
  });

  it('"escolher" o KR aparece onde há o que escolher; para resolver a lacuna, em todas', () => {
    const escolher = () => screen.queryAllByRole('button', { name: /Não move KR/ }).map(b => b.closest('.ini-linha')!.querySelector('.rol-abrir')!.textContent);
    montar();
    expect(escolher()).toEqual(['Sem KR nenhum']);
    fireEvent.click(within(screen.getByRole('group', { name: 'Visões salvas' })).getByRole('button', { name: /Sem KR/ }));
    expect(escolher()).toEqual(['Sem KR nenhum', 'Do ferramental']);
    cleanup();
    sessionStorage.clear();
    // Chegando pelo "não movem KR" do Plano: o mesmo recorte, a mesma oferta.
    montar({}, { idsDoRecorte: new Set(['y', 'z']), recorte: 'iniciativa_sem_kr' });
    expect(escolher()).toEqual(['Sem KR nenhum', 'Do ferramental']);
  });

  it('sem objetivo, a linha oferece vincular e abre o formulário', () => {
    montar({ iniciativas: [{ ...portfolio.iniciativas[0], objetivo_id: null, kr_id: null }] });
    fireEvent.click(within(grupo('Sem objetivo vinculado')).getByRole('button', { name: /Vincular objetivo/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('a não avaliada oferece "Avaliar"; a encerrada, não', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Encerradas' }));
    expect(within(linhaDe('Já entregue')).queryByRole('button', { name: /Avaliar/ })).toBeNull();
    fireEvent.click(within(linhaDe('Do ferramental')).getByRole('button', { name: /Avaliar/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('clicar em qualquer ponto da linha abre a iniciativa; num botão dela, só o botão', () => {
    const { onSelecionar } = montar();
    fireEvent.click(within(linhaDe('Com KR')).getByText('Em execução'));
    expect(onSelecionar).toHaveBeenCalledTimes(1);
    expect(onSelecionar).toHaveBeenCalledWith('x');
    fireEvent.click(within(linhaDe('Sem KR nenhum')).getByRole('button', { name: /Não move KR/ }));
    expect(onSelecionar).toHaveBeenCalledTimes(1);
  });

  it('"Limpar" só aparece quando há filtro ou busca, e desfaz os dois', () => {
    montar();
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar iniciativas' }), { target: { value: 'ferramental' } });
    expect(nomesEm(document.body)).toEqual(['Do ferramental']);
    expect(screen.getByRole('status').textContent).toBe('2 de 4');
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(nomesEm(document.body)).toHaveLength(3);
    expect(screen.getByRole('status').textContent).toBe('4 iniciativas');
  });
});

describe('a vista Matriz', () => {
  const ini = (nome: string, esforco: number | null, impacto2: number, gravidade: number, extra: Partial<Iniciativa> = {}) => (
    { id: nome, nome, objetivo_id: 'o', dono_id: 'p', fonte: 'risco', recurso: '', status: 'aprovada', esforco, impacto2, gravidade, version: 1, ...extra } as Iniciativa
  );
  // Pronta 4/1+4 = 8 · Cara 5/4+5 = 6,25 · Barata 3,5/2+4,5 = 6,25 · Lenta 3/2+1 = 2,5
  const PRONTA = ini('Pronta', 1, 4, 4, { status: 'concluida' });
  const CARA = ini('Cara', 4, 5, 5);
  const BARATA = ini('Barata', 2, 3.5, 4.5, { status: 'em_execucao' });
  const LENTA = ini('Lenta', 2, 3, 1);
  const TODAS = [PRONTA, CARA, BARATA, LENTA];
  const DOZE = Array.from({ length: 12 }, (_, n) => ini(`I${n + 1}`, 4, 5, 5 - n * 0.25));

  function montar(iniciativas: Iniciativa[], props: Partial<Parameters<typeof IniciativasTab>[0]> = {}, abreDetalhe = false) {
    const onSelecionar = vi.fn();
    const onMudarVista = vi.fn();
    const pfMatriz = { ...pf, error: null, patchEntidade: vi.fn(async () => true), portfolio: { ...pf.portfolio, iniciativas } } as unknown as UsePortfolio;
    const tela = (selecionada: string | null, aoSelecionar: (id: string | null) => void) => (
      <IniciativasTab
        riscos={[]} pf={pfMatriz} selecionada={selecionada} onSelecionar={aoSelecionar} onAbrirRisco={vi.fn()} onIrPara={vi.fn()}
        vistaPedida="matriz" onMudarVista={onMudarVista} {...props}
      />
    );
    function ComSelecao() {
      const [id, setId] = useState<string | null>(null);
      return tela(id, setId);
    }
    return { onSelecionar, onMudarVista, ...render(abreDetalhe ? <ComSelecao /> : tela(null, onSelecionar)) };
  }
  const titulo = () => document.querySelector('.page-title')!.textContent;
  const daFila = () => [...document.querySelectorAll('.matriz-fila li')].map(li => (
    [li.querySelector('.matriz-n')!.textContent, li.querySelector('.matriz-nome')!.textContent].join(' ')
  ));
  const cabecalhoDaFila = () => document.querySelector('.matriz-fila h2')!.textContent;
  const situacao = (valor: string) => {
    if (!screen.queryByRole('combobox', { name: 'Situação' })) fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Situação' }), { target: { value: valor } });
  };

  it('troca-se no cabeçalho, avisa o endereço e continua ao voltar à aba', () => {
    const { onMudarVista, unmount } = montar(TODAS, { vistaPedida: null });
    const vistas = within(screen.getByRole('group', { name: 'Vista das iniciativas' }));
    expect(vistas.getByRole('button', { name: 'Lista' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(vistas.getByRole('button', { name: 'Matriz' }));
    expect(onMudarVista).toHaveBeenCalledWith('matriz');
    expect(screen.getByRole('region', { name: /Esforço × impacto/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Portfólio de iniciativas' })).toBeNull();
    // Agrupar e ordenar são da lista; visões, busca e filtros valem nas duas.
    expect(screen.queryByRole('combobox', { name: 'Agrupar' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Visões salvas' })).toBeTruthy();
    unmount();
    montar(TODAS, { vistaPedida: null });
    expect(screen.getByRole('region', { name: /Esforço × impacto/ })).toBeTruthy();
  });

  it('o recorte do Painel é lista de trabalho: abre a Lista, mesmo com a Matriz na sessão', () => {
    montar(TODAS).unmount();
    montar(TODAS, { vistaPedida: null, recorte: 'iniciativa_parada', idsDoRecorte: new Set(['Cara']) });
    expect(screen.getByRole('region', { name: 'Portfólio de iniciativas' })).toBeTruthy();
    cleanup();
    // Dentro do recorte ainda dá para pedir a Matriz, e ela o respeita.
    montar(TODAS, { recorte: 'iniciativa_parada', idsDoRecorte: new Set(['Cara']) });
    expect(daFila()).toEqual(['1 Cara']);
  });

  it('a posição guardada é da vista em que se abriu a iniciativa: a outra começa do topo', () => {
    const guardada = () => {
      sessionStorage.setItem('riskMatrix.session.iniciativas.posicao', '900');
      vi.mocked(window.scrollTo).mockClear();
    };
    guardada();
    montar(TODAS); // a Lista guardou 900, e o link pede a Matriz
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    cleanup();
    guardada();
    montar(TODAS); // agora quem guardou foi a própria Matriz
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 900 });
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 });
  });

  it('trocar de vista não tira o foco do botão, mesmo depois de abrir e voltar', () => {
    vi.stubGlobal('scrollY', 900);
    montar(TODAS, {}, true);
    fireEvent.click(document.querySelector('.matriz-fila li button')!);
    fireEvent.click(screen.getByRole('button', { name: '← Voltar ao portfólio' }));
    vi.unstubAllGlobals();
    expect(document.activeElement).toBe(document.querySelector('.matriz-fila li button'));
    const lista = screen.getByRole('button', { name: 'Lista' });
    lista.focus();
    fireEvent.click(lista);
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    expect(document.activeElement).toBe(lista);
  });

  it('título, subtítulo e faixa só contam o que está aberto', () => {
    const { onSelecionar } = montar(TODAS);
    expect(titulo()).toBe('2 iniciativas abertas rendem mais com menos esforço');
    expect(document.querySelector('.page-subtitle')!.textContent).toBe('3 abertas e avaliadas. Quanto maior a nota, antes ela vem.');
    const faixa = screen.getByRole('note');
    expect(faixa.textContent).toContain('Comece por aqui: priorize Barata: nota 6,25, a maior da fila.');
    fireEvent.click(within(faixa).getByRole('button', { name: 'Abrir iniciativa' }));
    expect(onSelecionar).toHaveBeenCalledWith('Barata');
  });

  it('a linha da fila mostra a conta da nota, com vírgula', () => {
    montar(TODAS);
    expect(document.querySelector('.matriz-fila li')!.textContent).toBe('1BarataAna · 3,5 ÷ 2 + 4,5Ganho rápido6,25');
    // O nome comprido termina em reticências: inteiro, sob o mouse.
    expect(screen.getByTitle('Barata')).toBeTruthy();
  });

  it('sem nada aberto e avaliado, não recomenda por onde começar', () => {
    montar([PRONTA]);
    expect(titulo()).toBe('Nenhuma iniciativa aberta foi avaliada');
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByText('Nenhuma iniciativa avaliada neste recorte')).toBeTruthy();
    expect(screen.getByText(/As concluídas entram pela Situação, em Filtros/)).toBeTruthy();
  });

  it('a concluída só entra pelo filtro de Situação, com a palavra; a cancelada, nunca', () => {
    montar([...TODAS, ini('Descartada', 1, 5, 5, { status: 'cancelada' })]);
    expect(daFila()).toEqual(['1 Barata', '2 Cara', '3 Lenta']);
    situacao('concluida');
    expect(daFila()).toEqual(['1 Pronta']);
    expect(screen.getByRole('button', { name: /Pronta.*Concluída/ })).toBeTruthy();
    situacao('cancelada');
    expect(daFila()).toEqual([]);
  });

  it('o quadrante filtra a fila sem mudar a posição de ninguém', () => {
    montar(TODAS);
    fireEvent.click(screen.getByRole('button', { name: 'Ganho rápido · 2' }));
    expect(daFila()).toEqual(['1 Barata', '3 Lenta']);
    expect(cabecalhoDaFila()).toBe('Ganho rápido · 2');
    fireEvent.click(screen.getByRole('button', { name: /Limpar/ }));
    expect(daFila()).toEqual(['1 Barata', '2 Cara', '3 Lenta']);
    expect(cabecalhoDaFila()).toBe('Fila de prioridade');
  });

  it('o ponto mostra quem está nele, e o número só aparece quando há mais de uma', () => {
    montar([ini('A', 2, 4, 5), ini('B', 2, 4, 4), CARA]);
    const juntas = screen.getByRole('button', { name: '2 no mesmo ponto (esforço 2, impacto 4): A; B' });
    expect(juntas.textContent).toBe('2');
    expect(screen.getByRole('button', { name: 'Cara: prioridade 6,25' }).textContent).toBe('');
    fireEvent.click(juntas);
    expect(cabecalhoDaFila()).toBe('2 iniciativas no ponto');
    expect(screen.getByText('Esforço 2, impacto 4.')).toBeTruthy();
    expect(daFila()).toEqual(['1 A', '3 B']);
    fireEvent.click(juntas);
    expect(daFila()).toHaveLength(3);
  });

  it('ninguém com impacto baixo: a metade vazia diz por quê, e não oferece quadrante', () => {
    montar(TODAS);
    expect(screen.getByText(/Vazio: todas têm impacto 3 ou mais/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Não compensa/ })).toBeNull();
    cleanup();
    montar([...TODAS, ini('Fraca', 4, 1, 1)]);
    expect(screen.queryByText(/Vazio: todas/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Não compensa · 1' })).toBeTruthy();
    // Quadrante sem ninguém continua com nome no gráfico, mas não filtra nada.
    expect((screen.getByRole('button', { name: 'Baixa prioridade · 0' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('mostra as dez primeiras e o resto a pedido', () => {
    montar(DOZE);
    expect(daFila()).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Ver as 12' }));
    expect(daFila()).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar só as 10 primeiras' }));
    expect(daFila()).toHaveLength(10);
  });

  it('abrir pela fila e voltar devolve a lista como estava, com o foco nela', () => {
    montar(DOZE, {}, true);
    fireEvent.click(screen.getByRole('button', { name: 'Ver as 12' }));
    fireEvent.click(document.querySelector('.matriz-fila li:last-child button')!);
    expect(screen.getByRole('heading', { name: 'Detalhe da iniciativa' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '← Voltar ao portfólio' }));
    expect(daFila()).toHaveLength(12);
    expect(document.activeElement).toBe(document.querySelector('.matriz-fila li:last-child button'));
  });

  it('a aberta sem nota fica fora, e a fila diz como trazê-la', () => {
    montar([CARA, ini('Nova', null, 4, 4)]);
    expect(document.querySelector('.page-subtitle')!.textContent).toContain('1 de 2 abertas avaliadas');
    expect(document.querySelector('.matriz-fila')!.textContent).toContain('1 aberta está fora, sem nota');
    fireEvent.click(screen.getByRole('button', { name: /Avaliar “Nova”/ }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('o detalhe no celular', () => {
  const abrir = (descricao: string) => {
    const comTexto = { ...pf, portfolio: { ...pf.portfolio, iniciativas: [{ ...iniciativas[0], descricao }] } } as UsePortfolio;
    render(<><LugarDasAcoes /><IniciativasTab riscos={[]} pf={comTexto} selecionada="a" onSelecionar={() => {}} onAbrirRisco={() => {}} onIrPara={() => {}} /></>);
  };
  afterEach(() => { vi.unstubAllGlobals(); });

  it('Editar e + Marco sobem para a barra do topo', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    abrir('Curta');
    const topo = document.querySelector<HTMLElement>('.header-acoes')!;
    expect(within(topo).getAllByRole('button').map(b => b.textContent)).toEqual(['Editar', '+ Marco']);
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(1);
  });

  it('a descrição cortada oferece "Ler tudo"; a que cabe inteira, não', () => {
    const altura = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
    abrir('Texto longo');
    fireEvent.click(screen.getByRole('button', { name: 'Ler tudo', expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Recolher', expanded: true }));
    expect(screen.getByRole('button', { name: 'Ler tudo' })).toBeTruthy();
    cleanup();
    altura.mockReturnValue(60);
    abrir('Curta');
    expect(screen.queryByRole('button', { name: 'Ler tudo' })).toBeNull();
  });
});
