// @vitest-environment jsdom
import { useState, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AcaoRisco, Iniciativa, Objetivo, Pessoa, StoredRiskRecord } from '../../types';
import { FILTRO_VAZIO, type FiltroRiscos } from '../../lib/linhasDeRisco';
import { FilaRiscos } from './FilaRiscos';

afterEach(cleanup);
beforeEach(() => { sessionStorage.clear(); });

let seq = 0;
function risco(r: Partial<StoredRiskRecord> = {}): StoredRiskRecord {
  const id = `r${++seq}`;
  return {
    id, version: 1, area: 'S&OP', rotina: '', categoria: '', risco: `Risco ${id}`, resposta: 'Mitigar',
    probab: 5, impact: 5, acoes: '', resultado: '', esforco: null, impacto2: null, gravidade: null,
    recurso: '', responsavel: '', status: '', obs: '', situacao: '', ...r,
  };
}
function acao(a: Partial<AcaoRisco>): AcaoRisco {
  return {
    id: `a${++seq}`, risco_id: null, iniciativa_id: null, descricao: 'x', dono_id: null, prazo: null,
    indicador_sucesso: '', status: 'aberta', triagem: '', version: 1, updated_at: '', ...a,
  };
}
const PESSOAS = [{ id: 'p1', nome: 'Ana', ativo: true }] as Pessoa[];
const OBJETIVOS = [{ id: 'o1', descricao: 'Reduzir ruptura' }] as Objetivo[];
const INICIATIVAS = [
  { id: 'i1', nome: 'Revisar parâmetros', status: 'em_execucao', objetivo_id: 'o1' },
  { id: 'i2', nome: 'Sem rumo', status: 'aprovada', objetivo_id: null },
] as Iniciativa[];

const cabecalho = (titulo: ReactNode, subtitulo: string, faixa?: ReactNode) => (
  <><div data-testid="cab">{titulo}</div><p data-testid="sub">{subtitulo}</p>{faixa}</>
);

type Props = Parameters<typeof FilaRiscos>[0];
function montar(records: StoredRiskRecord[], acoes: AcaoRisco[], extra: Partial<Props> = {}, filtroInicial: FiltroRiscos = FILTRO_VAZIO) {
  const chamadas = {
    onAtualizarRisco: vi.fn(async (_id: string, _patch: object) => true),
    onAbrirRisco: vi.fn(), onVerFalta: vi.fn(), onAbrirIniciativa: vi.fn(), onAbrirObjetivo: vi.fn(),
    onVincular: vi.fn(), onIrParaTriagem: vi.fn(), onAddRow: vi.fn(),
  };
  function Tela() {
    const [filtro, setFiltro] = useState(filtroInicial);
    return (
      <FilaRiscos
        records={records} acoes={acoes} iniciativas={INICIATIVAS} objetivos={OBJETIVOS} pessoas={PESSOAS}
        saveStatus={{}} filtro={filtro} onFiltro={setFiltro} cabecalho={cabecalho} hoje="2026-12-12" {...chamadas} {...extra}
      />
    );
  }
  render(<Tela />);
  return chamadas;
}

const grupo = (nome: string) => screen.getByRole('group', { name: nome });
const titulos = () => screen.getAllByRole('group').map(g => g.getAttribute('aria-label')).filter(n => n !== 'Estado do risco');
const nomesEm = (el: HTMLElement) => [...el.querySelectorAll('.rol-abrir')].map(b => b.textContent);
const linhaDe = (nome: string) => screen.getByRole('button', { name: nome }).closest('li')!;
const pilula = (nome: RegExp) => within(grupo('Estado do risco')).getByRole('button', { name: nome });
const pilulas = () => within(grupo('Estado do risco')).getAllByRole('button').map(b => b.textContent);
const abrirCaminho = (nome: string) => fireEvent.click(screen.getByRole('button', { name: `O que foi feito: ${nome}`, expanded: false }));
/** O aviso do que acabou de acontecer, fixo na base da janela. */
const aviso = () => document.querySelector('.undo-snackbar')?.textContent ?? null;

describe('a fila', () => {
  it('o título afirma o número e os grupos seguem a ordem da decisão', () => {
    const a = risco({ risco: 'Pronto A' });
    const c = risco({ risco: 'Em C' });
    montar([
      a, risco({ risco: 'Sem B', probab: null, impact: null }), c,
      risco({ risco: 'Mit D', situacao: 'mitigado', data_situacao: '2026-03-01' }), risco({ risco: '' }),
    ], [acao({ risco_id: a.id, status: 'concluida', dono_id: 'p1' }), acao({ risco_id: c.id })]);
    expect(screen.getByTestId('cab').textContent).toBe('1 risco já foi tratado e ninguém o fechou');
    expect(titulos()).toEqual(['Pronto para fechar', 'Sem tratamento', 'Em tratamento', 'Mitigado']);
    // A linha em branco não é risco.
    expect(pilulas()).toEqual(['Todos4', 'Pronto para fechar1', 'Sem tratamento1', 'Em tratamento1', 'Mitigado1']);
  });

  it('os dois grupos que pedem decisão abrem; os outros esperam recolhidos', () => {
    const c = risco({ risco: 'Em C' });
    montar([risco({ risco: 'Sem B' }), c], [acao({ risco_id: c.id })]);
    expect(screen.getByRole('button', { name: 'Sem tratamento', expanded: true })).toBeTruthy();
    expect(nomesEm(grupo('Em tratamento'))).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Em tratamento', expanded: false }));
    expect(nomesEm(grupo('Em tratamento'))).toEqual(['Em C']);
  });

  it('cada grupo mostra os cinco mais críticos e oferece o resto', () => {
    montar([1, 2, 3, 4, 5, 6, 7].map(n => risco({ risco: `Risco ${n}`, probab: 1, impact: n })), []);
    expect(nomesEm(grupo('Sem tratamento'))).toEqual(['Risco 7', 'Risco 6', 'Risco 5', 'Risco 4', 'Risco 3']);
    expect(grupo('Sem tratamento').textContent).toContain('e mais 2');
    fireEvent.click(screen.getByRole('button', { name: 'ver todos: Sem tratamento' }));
    expect(nomesEm(grupo('Sem tratamento'))).toHaveLength(7);
  });

  it('a faixa do grupo diz os críticos, os sem nota e quantos contam no ano', () => {
    montar([
      risco(), risco(), risco({ probab: null }), risco({ probab: 1 }),
      risco({ situacao: 'mitigado', data_situacao: '2026-03-01' }), risco({ situacao: 'mitigado', data_situacao: '2025-03-01' }),
    ], []);
    expect(grupo('Sem tratamento').textContent).toContain('2 críticos1 sem nota');
    expect(grupo('Mitigado').textContent).toContain('1 em 2026, conta para o comitê');
  });

  it('a linha diz a criticidade e o tratamento por forma, palavra e número', () => {
    const a = risco({ risco: 'Pronto A' });
    montar([a, risco({ risco: 'Sem B', probab: 4, impact: 2 })], [acao({ risco_id: a.id, status: 'concluida', dono_id: 'p1' })]);
    const crit = (nome: string) => linhaDe(nome).querySelector('.criticidade')!;
    expect(crit('Pronto A').textContent).toBe('Crítico25');
    expect(crit('Pronto A').getAttribute('data-tier')).toBe('critico');
    expect(crit('Sem B').textContent).toBe('Médio8');
    expect(linhaDe('Pronto A').textContent).toContain('ação concluída');
    expect(linhaDe('Pronto A').textContent).toContain('Ana');
    expect(linhaDe('Pronto A').querySelector('.estado-tarefa')?.getAttribute('data-estado')).toBe('concluida');
    // Nenhuma ação é elo solto: triângulo e tinta de alerta, não um texto cinza.
    const sem = linhaDe('Sem B').querySelector('.estado-tarefa');
    expect(sem?.getAttribute('data-estado')).toBe('atrasada');
    expect(sem?.textContent).toBe('nenhuma ação');
  });

  it('o que falta na linha abre o formulário na aba em que se preenche', () => {
    const sem = risco({ risco: 'Sem nota', probab: null, impact: null });
    const { onAbrirRisco } = montar([sem], []);
    const linha = within(linhaDe('Sem nota'));
    for (const [botao, aba] of [['dar nota P × I', 'resumo'], ['definir', 'tratamento'], ['+ Ação', 'tratamento']]) {
      fireEvent.click(linha.getByRole('button', { name: botao }));
      expect(onAbrirRisco, botao).toHaveBeenLastCalledWith(sem.id, aba);
    }
  });

  it('sem risco esperando fechamento, o título usa a reserva', () => {
    montar([risco()], []);
    expect(screen.getByTestId('cab').textContent).toBe('Nenhum risco esperando fechamento');
  });

  it('sem risco nenhum, o convite usa o mesmo verbo do cabeçalho', () => {
    const { onAddRow } = montar([], []);
    fireEvent.click(screen.getByRole('button', { name: '+ Novo risco' }));
    expect(onAddRow).toHaveBeenCalledTimes(1);
  });

  it('diz onde estão os que não pedem mais decisão', () => {
    montar([risco(), risco({ situacao: 'obsoleto' }), risco({ situacao: 'descartado' })], []);
    expect(pilulas()[0]).toBe('Todos1');
    expect(screen.getByText('2 riscos obsoletos ou descartados ficam fora da fila e no fim da Tabela.')).toBeTruthy();
  });

  it('"Faltam dados" conta só os mapeados, e cada campo leva à Tabela já filtrada', () => {
    const { onVerFalta } = montar([
      risco({ probab: null, impact: null, responsavel: 'X', exposicao_rs: 10 }), risco({ resposta: '' }), risco({ risco: '' }),
    ], []);
    const campos = within(screen.getByRole('complementary', { name: 'Faltam dados' })).getAllByRole('button', { name: /1\/2/ });
    expect(campos.map(c => c.textContent)).toEqual(['Nota P × I1/2 →', 'Resposta1/2 →', 'Dono1/2 →', 'Exposição em R$1/2 →']);
    campos.forEach(c => fireEvent.click(c));
    expect(onVerFalta.mock.calls).toEqual([['nota'], ['resposta'], ['dono'], ['exposicao']]);
  });
});

describe('a barra', () => {
  it('a pílula conta o que vai mostrar: respeita os outros filtros', () => {
    const a = risco({ risco: 'Pronto do CD', area: 'CD' });
    montar([a, risco({ area: 'CD' }), risco(), risco()], [acao({ risco_id: a.id, status: 'concluida' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Área' }), { target: { value: 'CD' } });
    expect(pilulas()).toEqual(['Todos2', 'Pronto para fechar1', 'Sem tratamento1', 'Em tratamento0', 'Mitigado0']);
    // Escolher um estado não muda a contagem dos outros.
    fireEvent.click(pilula(/^Pronto/));
    expect(pilulas()).toEqual(['Todos2', 'Pronto para fechar1', 'Sem tratamento1', 'Em tratamento0', 'Mitigado0']);
    expect(titulos()).toEqual(['Pronto para fechar']);
  });

  it('filtrado, o grupo vem aberto e inteiro, sem botão que esconda o que se achou', () => {
    const vivos = [1, 2, 3, 4, 5, 6].map(n => risco({ risco: `Vivo ${n}` }));
    montar(vivos, vivos.map(r => acao({ risco_id: r.id })));
    expect(nomesEm(grupo('Em tratamento'))).toEqual([]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'vivo' } });
    expect(nomesEm(grupo('Em tratamento'))).toHaveLength(6);
    expect(screen.queryByRole('button', { name: 'Em tratamento' })).toBeNull();
  });

  it('"Aceito" só ocupa lugar na barra quando existe algum', () => {
    montar([risco()], []);
    expect(pilulas()).toHaveLength(5);
    cleanup();
    montar([risco({ resposta: 'Aceitar' })], []);
    expect(pilulas().at(-1)).toBe('Aceito1');
  });

  it('"Falta preencher" diz quantos faltam, e "Limpar" mantém o estado escolhido', () => {
    montar([risco({ risco: 'Com nota' }), risco({ risco: 'Sem nota', probab: null })], []);
    fireEvent.click(pilula(/^Sem tratamento/));
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    const falta = screen.getByRole('combobox', { name: 'Falta preencher' });
    expect([...falta.querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Tanto faz', 'Nota P × I · 1', 'Resposta · 0', 'Dono · 2', 'Exposição em R$ · 2',
    ]);
    fireEvent.change(falta, { target: { value: 'nota' } });
    expect(nomesEm(grupo('Sem tratamento'))).toEqual(['Sem nota']);
    expect(screen.getByRole('button', { name: 'Filtros · 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(nomesEm(grupo('Sem tratamento'))).toEqual(['Com nota', 'Sem nota']);
    expect(pilula(/^Sem tratamento/).getAttribute('aria-pressed')).toBe('true');
  });

  it('nada passa no filtro: a saída limpa tudo, inclusive o estado', () => {
    montar([risco({ risco: 'Falta de caixa' })], [], {}, { ...FILTRO_VAZIO, busca: 'zebra', grupo: 'mitigado' });
    expect(titulos()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(nomesEm(grupo('Sem tratamento'))).toEqual(['Falta de caixa']);
  });
});

describe('a linha aberta mostra o caminho', () => {
  it('da ação à iniciativa e ao objetivo, cada elo com o seu link', () => {
    const r = risco({ risco: 'Em C', exposicao_rs: 1_200_000 });
    const { onAbrirIniciativa, onAbrirObjetivo, onAbrirRisco } = montar([r], [
      acao({ risco_id: r.id, iniciativa_id: 'i1', descricao: 'Rever o alvo', dono_id: 'p1', prazo: '2026-12-20', status: 'em_andamento' }),
      acao({ risco_id: r.id, descricao: 'Desistimos', status: 'cancelada' }),
    ], {}, { ...FILTRO_VAZIO, grupo: 'em_tratamento' });
    abrirCaminho('Em C');
    const caminho = within(linhaDe('Em C'));
    expect(caminho.getByText('Rever o alvo').parentElement!.textContent).toBe('AçãoRever o alvoEm andamento · Ana · prazo 20/12/26');
    expect(caminho.queryByText('Desistimos')).toBeNull();
    expect(linhaDe('Em C').textContent).toContain('Em execução; o risco fecha quando ela concluir');
    expect(linhaDe('Em C').textContent).toContain('Exposição R$ 1,2 mi');
    fireEvent.click(caminho.getByRole('button', { name: 'Revisar parâmetros' }));
    expect(onAbrirIniciativa).toHaveBeenCalledWith('i1');
    fireEvent.click(caminho.getByRole('button', { name: 'Reduzir ruptura' }));
    expect(onAbrirObjetivo).toHaveBeenCalledWith('o1');
    fireEvent.click(caminho.getByRole('button', { name: 'Abrir o risco →' }));
    expect(onAbrirRisco).toHaveBeenLastCalledWith(r.id);
    // Uma linha aberta por vez, e ela fecha pelo mesmo botão.
    fireEvent.click(caminho.getByRole('button', { name: 'O que foi feito: Em C', expanded: true }));
    expect(caminho.queryByText('Rever o alvo')).toBeNull();
  });

  it('ação fora de iniciativa não sustenta objetivo, e oferece o vínculo', () => {
    const r = risco({ risco: 'Em C' });
    const solta = acao({ risco_id: r.id, descricao: 'Solta' });
    const { onVincular } = montar([r], [solta, acao({ risco_id: r.id, iniciativa_id: 'i2' })], {}, { ...FILTRO_VAZIO, grupo: 'em_tratamento' });
    abrirCaminho('Em C');
    expect(linhaDe('Em C').textContent).toContain('Não sustenta objetivo');
    expect(linhaDe('Em C').textContent).toContain('A iniciativa não tem objetivo');
    fireEvent.click(screen.getByRole('button', { name: 'Vincular a uma iniciativa →' }));
    expect(onVincular).toHaveBeenCalledWith(solta.id);
  });

  it('sem ação, diz que não há; aceito não cobra nenhuma', () => {
    montar([risco({ risco: 'Sem B' }), risco({ risco: 'Aceito E', resposta: 'Aceitar' })], [], {}, { ...FILTRO_VAZIO, area: 'S&OP' });
    abrirCaminho('Sem B');
    expect(linhaDe('Sem B').textContent).toContain('Nenhuma ação no plano.');
    abrirCaminho('Aceito E');
    expect(linhaDe('Aceito E').textContent).toContain('Risco aceito: não se cobra ação.');
    expect(linhaDe('Sem B').textContent).not.toContain('Nenhuma ação no plano.');
  });

  it('a situação muda ali mesmo, com a data do dia, e o aviso diz para onde a linha foi', async () => {
    const r = risco({ risco: 'Sem B' });
    const { onAtualizarRisco } = montar([r], []);
    abrirCaminho('Sem B');
    const situacao = () => screen.getByRole('combobox', { name: 'Situação declarada' });
    fireEvent.change(situacao(), { target: { value: 'obsoleto' } });
    expect(onAtualizarRisco).toHaveBeenLastCalledWith(r.id, { situacao: 'obsoleto', data_situacao: '2026-12-12' });
    await waitFor(() => expect(aviso()).toContain('Obsoleto: Sem B. Saiu da fila e está no fim da Tabela.'));
    fireEvent.change(situacao(), { target: { value: 'validado' } });
    await waitFor(() => expect(aviso()).toContain('Validado: Sem B.'));
    expect(aviso()).not.toContain('Saiu da fila');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(aviso()).toBeNull();
  });

  it('tirar a situação tira a data; a que está declarada diz desde quando', async () => {
    const r = risco({ risco: 'Mit D', situacao: 'mitigado', data_situacao: '2026-03-01' });
    const { onAtualizarRisco } = montar([r], [], {}, { ...FILTRO_VAZIO, grupo: 'mitigado' });
    expect(linhaDe('Mit D').textContent).toContain('em 01/03/2026');
    abrirCaminho('Mit D');
    expect(linhaDe('Mit D').textContent).toContain('Desde 01/03/2026. Tratei a ameaça');
    fireEvent.change(screen.getByRole('combobox', { name: 'Situação declarada' }), { target: { value: '' } });
    expect(onAtualizarRisco).toHaveBeenCalledWith(r.id, { situacao: '', data_situacao: null });
    await waitFor(() => expect(aviso()).toContain('Sem situação: Mit D.'));
  });
});

describe('fechar o risco', () => {
  it('Declarar mitigado mostra o que foi feito e só grava depois do sim', async () => {
    const a = risco({ risco: 'Pronto A' });
    const { onAtualizarRisco } = montar([a], [
      acao({ risco_id: a.id, status: 'concluida', descricao: 'Trocar o fornecedor' }), acao({ risco_id: a.id, status: 'cancelada', descricao: 'Desistimos' }),
    ]);
    const declarar = () => fireEvent.click(screen.getByRole('button', { name: 'Declarar mitigado' }));
    declarar();
    const dialogo = await screen.findByRole('dialog', { name: 'Declarar "Pronto A" como mitigado?' });
    expect(within(dialogo).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Trocar o fornecedor']);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Manter' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onAtualizarRisco).not.toHaveBeenCalled();

    declarar();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Declarar mitigado' }));
    await waitFor(() => expect(onAtualizarRisco).toHaveBeenCalledWith(a.id, { situacao: 'mitigado', data_situacao: '2026-12-12' }));
    await waitFor(() => expect(aviso()).toContain('Mitigado: Pronto A.'));
  });

  it('409: o aviso fala do conflito que a gravação acabou de encontrar, e não diz que declarou', async () => {
    const a = risco({ risco: 'Pronto A' });
    const acoes = [acao({ risco_id: a.id, status: 'concluida' })];
    function Tela() {
      const [status, setStatus] = useState<Props['saveStatus']>({});
      return (
        <FilaRiscos
          records={[a]} acoes={acoes} iniciativas={[]} objetivos={[]} pessoas={[]} filtro={FILTRO_VAZIO} onFiltro={vi.fn()}
          saveStatus={status} onAtualizarRisco={async id => { setStatus({ [id]: 'conflict' }); return false; }}
          onAbrirRisco={vi.fn()} onVerFalta={vi.fn()} onAbrirIniciativa={vi.fn()} onAbrirObjetivo={vi.fn()} onVincular={vi.fn()}
          onIrParaTriagem={vi.fn()} onAddRow={vi.fn()} cabecalho={cabecalho} hoje="2026-12-12"
        />
      );
    }
    render(<Tela />);
    fireEvent.click(screen.getByRole('button', { name: 'Declarar mitigado' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Declarar mitigado' }));
    await waitFor(() => expect(aviso()).toContain('Outra pessoa editou este risco'));
    expect(document.querySelector('.undo-snackbar')!.getAttribute('role')).toBe('alert');
    expect(aviso()).not.toContain('Mitigado:');
    // E a linha que não gravou diz o mesmo.
    expect(linhaDe('Pronto A').textContent).toContain('Outra pessoa editou este risco');
  });

  it('a faixa fecha os críticos prontos: lista quais antes de gravar, um por vez', async () => {
    const a = risco({ risco: 'Crítico A' });
    const b = risco({ risco: 'Crítico B', impact: 4 });
    const c = risco({ risco: 'Baixo C', probab: 1, impact: 1 });
    const { onAtualizarRisco } = montar([a, b, c], [a, b, c].map(r => acao({ risco_id: r.id, status: 'concluida' })));
    expect(screen.getByTestId('sub').textContent).toBe('O plano de ação terminou; falta dizer se a ameaça caiu de fato.');
    const faixa = screen.getByRole('note');
    expect(faixa.textContent).toContain('Comece por aqui: feche os 2 riscos críticos de S&OP com ação concluída.');
    // Uma ação, um lugar: nada mais na tela fecha os dois de uma vez.
    expect(screen.getAllByRole('button', { name: /^Fechar/ })).toEqual([within(faixa).getByRole('button', { name: 'Fechar os 2' })]);

    fireEvent.click(within(faixa).getByRole('button', { name: 'Fechar os 2' }));
    const d = await screen.findByRole('dialog', { name: 'Fechar 2 riscos críticos como mitigados?' });
    // A consequência traz parágrafo e lista: dentro de um <p> a marcação é inválida.
    expect(d.querySelector('p p, p ul')).toBeNull();
    expect(within(d).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Crítico A', 'Crítico B']);
    fireEvent.click(within(d).getByRole('button', { name: /Declarar 2 mitigados/ }));
    await waitFor(() => expect(onAtualizarRisco.mock.calls.map(x => x[0])).toEqual([a.id, b.id]));
    await waitFor(() => expect(aviso()).toContain('2 riscos declarados mitigados.'));
  });

  it('no primeiro que não grava, para e diz onde parou', async () => {
    const [a, b, c] = ['A', 'B', 'C'].map(n => risco({ risco: `Crítico ${n}` }));
    const { onAtualizarRisco } = montar([a, b, c], [a, b, c].map(r => acao({ risco_id: r.id, status: 'concluida' })));
    onAtualizarRisco.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar os 3' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Declarar 3 mitigados/ }));
    await waitFor(() => expect(aviso()).toContain('1 de 3 declarados. Parou em "Crítico B": Não foi possível salvar. Tente de novo.'));
    expect(onAtualizarRisco).toHaveBeenCalledTimes(2);
  });

  it('prontos sem nenhum crítico: a faixa fecha todos, e o diálogo não os chama de críticos', async () => {
    const rs = [risco({ probab: 2, impact: 3 }), risco({ probab: null, impact: null })];
    const { onAtualizarRisco } = montar(rs, rs.map(r => acao({ risco_id: r.id, status: 'concluida' })));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar os 2' }));
    const d = await screen.findByRole('dialog', { name: 'Fechar 2 riscos como mitigados?' });
    fireEvent.click(within(d).getByRole('button', { name: /Declarar 2 mitigados/ }));
    await waitFor(() => expect(onAtualizarRisco).toHaveBeenCalledTimes(2));
  });

  it('um só pronto: a faixa abre o mesmo diálogo da linha', async () => {
    const a = risco({ risco: 'Único A' });
    montar([a], [acao({ risco_id: a.id, status: 'concluida' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar o risco' }));
    expect(await screen.findByRole('dialog', { name: 'Declarar "Único A" como mitigado?' })).toBeTruthy();
  });
});

describe('por onde começar', () => {
  it('sem pronto para fechar, a faixa manda criar o plano do mais crítico', () => {
    const sem = risco({ risco: 'Sem ação' });
    const outro = risco();
    const { onAbrirRisco } = montar([sem, outro], [acao({ risco_id: outro.id })]);
    const botao = screen.getByRole('button', { name: 'Criar plano de ação' });
    expect(within(screen.getByRole('note')).getByRole('button')).toBe(botao);
    fireEvent.click(botao);
    expect(onAbrirRisco).toHaveBeenCalledWith(sem.id, 'tratamento');
  });

  it('sem nada esperando decisão, não há faixa', () => {
    const a = risco();
    montar([a], [acao({ risco_id: a.id })]);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByTestId('sub').textContent).toBe('Cada risco mapeado no estado em que pede decisão: fechar, tratar ou acompanhar.');
  });

  it('plano que só existe no texto antigo: a faixa manda extrair antes de cobrar tratamento', () => {
    const { onIrParaTriagem } = montar([risco({ acoes: '1. Rever o contrato' }), risco()], []);
    const faixa = screen.getByRole('note');
    expect(faixa.textContent).toContain('extraia o plano de ação de 1 risco na Triagem; sem isso ele aparece sem tratamento.');
    fireEvent.click(within(faixa).getByRole('button', { name: 'Ir para a Triagem' }));
    expect(onIrParaTriagem).toHaveBeenCalledTimes(1);
  });
});
