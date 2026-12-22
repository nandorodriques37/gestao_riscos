// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { AcaoRisco, Pessoa, StoredRiskRecord } from '../../types';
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
const ana: Pessoa = { id: 'p1', nome: 'Ana', papel: '', area: '', dias_projeto_mes: null, ativo: true, version: 1, updated_at: '' };

const cabecalho = (titulo: ReactNode, subtitulo: string, faixa?: ReactNode) => (
  <><div data-testid="cab">{titulo}</div><p data-testid="sub">{subtitulo}</p>{faixa}</>
);

function montar(records: StoredRiskRecord[], acoes: AcaoRisco[], extra: Partial<Parameters<typeof FilaRiscos>[0]> = {}) {
  const onAtualizarRisco = vi.fn(async (_id: string, _patch: object) => true);
  const onAbrirRisco = vi.fn();
  render(
    <FilaRiscos
      records={records} acoes={acoes} iniciativas={[]} pessoas={[ana]} saveStatus={{}}
      onAtualizarRisco={onAtualizarRisco} onAbrirRisco={onAbrirRisco} onVerRegistro={vi.fn()} onAddRow={vi.fn()}
      cabecalho={cabecalho} hoje="2026-12-12" {...extra}
    />,
  );
  return { onAtualizarRisco, onAbrirRisco };
}

describe('FilaRiscos', () => {
  it('título afirma o número e os grupos seguem a ordem da decisão', () => {
    const a = risco({ risco: 'Pronto A' });
    const b = risco({ risco: 'Sem B', probab: null, impact: null });
    const c = risco({ risco: 'Em C' });
    const d = risco({ risco: 'Mit D', situacao: 'mitigado', data_situacao: '2026-03-01' });
    const em_branco = risco({ risco: '', probab: 5, impact: 5 });
    montar([a, b, c, d, em_branco], [
      acao({ risco_id: a.id, status: 'concluida', dono_id: 'p1' }), acao({ risco_id: c.id }),
    ]);
    expect(screen.getByTestId('cab').textContent).toBe('1 risco já foi tratado e ninguém o fechou');
    const grupos = screen.getAllByRole('region').map(g => g.getAttribute('aria-label'));
    expect(grupos).toEqual(['Pronto para fechar', 'Sem tratamento', 'Em tratamento', 'Mitigado']);
    // Sem nota vira link, com dono "definir"; o pronto mostra o dono da ação.
    expect(screen.getByRole('button', { name: 'dar nota P × I' })).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('ação concluída')).toBeTruthy();
    expect(screen.getByText('nenhuma ação')).toBeTruthy();
    // A linha em branco não é risco.
    expect(screen.getByText('riscos mapeados, com descrição').parentElement?.textContent).toContain('4');
  });

  it('a linha diz a criticidade e o tratamento por forma, palavra e número', () => {
    const a = risco({ risco: 'Pronto A', probab: 5, impact: 5 });
    const b = risco({ risco: 'Sem B', probab: 4, impact: 2 });
    montar([a, b], [acao({ risco_id: a.id, status: 'concluida' })]);
    const linha = (nome: string) => screen.getByRole('button', { name: nome }).closest('li')!;
    const crit = (nome: string) => linha(nome).querySelector('.criticidade')!;
    expect(crit('Pronto A').textContent).toBe('Crítico25');
    expect(crit('Pronto A').getAttribute('data-tier')).toBe('critico');
    expect(crit('Sem B').textContent).toBe('Médio8');
    expect(linha('Pronto A').querySelector('.estado-tarefa')?.getAttribute('data-estado')).toBe('concluida');
    // Nenhuma ação é elo solto: triângulo e tinta de alerta, não mais um texto cinza.
    const sem = linha('Sem B').querySelector('.estado-tarefa');
    expect(sem?.getAttribute('data-estado')).toBe('atrasada');
    expect(sem?.textContent).toBe('nenhuma ação');
  });

  it('sem risco esperando fechamento usa a reserva', () => {
    montar([risco()], []);
    expect(screen.getByTestId('cab').textContent).toBe('Nenhum risco esperando fechamento');
  });

  it('"dar nota P × I" e "+ Ação" abrem o modal na aba certa', () => {
    const sem = risco({ risco: 'Sem nota', probab: null, impact: null });
    const { onAbrirRisco } = montar([sem], []);
    fireEvent.click(screen.getByRole('button', { name: 'dar nota P × I' }));
    expect(onAbrirRisco).toHaveBeenCalledWith(sem.id, 'resumo');
    fireEvent.click(screen.getByRole('button', { name: '+ Ação' }));
    expect(onAbrirRisco).toHaveBeenCalledWith(sem.id, 'tratamento');
  });

  it('Declarar mitigado pede confirmação e grava situação + data; "Manter" não grava', async () => {
    const a = risco({ risco: 'Pronto A' });
    const { onAtualizarRisco } = montar([a], [acao({ risco_id: a.id, status: 'concluida' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Declarar mitigado' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Manter' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onAtualizarRisco).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Declarar mitigado' }));
    const d2 = await screen.findByRole('dialog');
    fireEvent.click(within(d2).getByRole('button', { name: 'Declarar mitigado' }));
    await waitFor(() => expect(onAtualizarRisco).toHaveBeenCalledWith(a.id, { situacao: 'mitigado', data_situacao: '2026-12-12' }));
    expect((await screen.findByRole('status')).textContent).toContain('Declarado mitigado');
  });

  it('409 na gravação mostra o aviso de conflito e não diz que declarou', async () => {
    const a = risco({ risco: 'Pronto A' });
    const { onAtualizarRisco } = montar([a], [acao({ risco_id: a.id, status: 'concluida' })], {
      saveStatus: { [a.id]: 'conflict' },
    });
    onAtualizarRisco.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Declarar mitigado' }));
    const d = await screen.findByRole('dialog');
    fireEvent.click(within(d).getByRole('button', { name: 'Declarar mitigado' }));
    await waitFor(() => expect(screen.getAllByText(/Outra pessoa editou este risco/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/^Declarado mitigado/)).toBeNull();
  });

  it('a faixa fecha os críticos prontos: lista quais antes de gravar, um por vez', async () => {
    const a = risco({ risco: 'Crítico A', probab: 5, impact: 5 });
    const b = risco({ risco: 'Crítico B', probab: 5, impact: 4 });
    const c = risco({ risco: 'Baixo C', probab: 1, impact: 1 });
    const { onAtualizarRisco } = montar([a, b, c], [a, b, c].map(r => acao({ risco_id: r.id, status: 'concluida' })));
    expect(screen.getByTestId('sub').textContent).toBe('O plano de ação terminou; falta dizer se a ameaça caiu de fato.');
    const faixa = screen.getByRole('note');
    expect(faixa.textContent).toContain('Comece por aqui: feche os 2 riscos críticos de S&OP com ação concluída.');
    // Uma ação, um lugar: o grupo não repete o botão da faixa.
    expect(screen.getAllByRole('button', { name: /^Fechar/ })).toEqual([within(faixa).getByRole('button', { name: 'Fechar os 2' })]);

    fireEvent.click(within(faixa).getByRole('button', { name: 'Fechar os 2' }));
    const d = await screen.findByRole('dialog', { name: 'Fechar 2 riscos críticos como mitigados?' });
    // A consequência traz parágrafo e lista: dentro de um <p> a marcação é inválida.
    expect(d.querySelector('p p, p ul')).toBeNull();
    expect(within(d).getByText('Crítico A')).toBeTruthy();
    expect(within(d).getByText('Crítico B')).toBeTruthy();
    expect(within(d).queryByText('Baixo C')).toBeNull();
    fireEvent.click(within(d).getByRole('button', { name: /Declarar 2 mitigados/ }));
    await waitFor(() => expect(onAtualizarRisco).toHaveBeenCalledTimes(2));
    expect(onAtualizarRisco.mock.calls.map(c => c[0])).toEqual([a.id, b.id]);
  });

  it('prontos sem nenhum crítico: a faixa fecha todos, e o diálogo não os chama de críticos', async () => {
    const a = risco({ risco: 'Médio A', probab: 2, impact: 3 });
    const b = risco({ risco: 'Sem nota B', probab: null, impact: null });
    const { onAtualizarRisco } = montar([a, b], [a, b].map(r => acao({ risco_id: r.id, status: 'concluida' })));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar os 2' }));
    const d = await screen.findByRole('dialog', { name: 'Fechar 2 riscos como mitigados?' });
    fireEvent.click(within(d).getByRole('button', { name: /Declarar 2 mitigados/ }));
    await waitFor(() => expect(onAtualizarRisco).toHaveBeenCalledTimes(2));
  });

  it('um só pronto: a faixa abre o mesmo diálogo da linha', async () => {
    const a = risco({ risco: 'Único A' });
    const { onAtualizarRisco } = montar([a], [acao({ risco_id: a.id, status: 'concluida' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar o risco' }));
    const d = await screen.findByRole('dialog', { name: 'Declarar "Único A" como mitigado?' });
    fireEvent.click(within(d).getByRole('button', { name: 'Declarar mitigado' }));
    await waitFor(() => expect(onAtualizarRisco).toHaveBeenCalledWith(a.id, { situacao: 'mitigado', data_situacao: '2026-12-12' }));
  });

  it('"Criar plano de ação" fica na faixa ou no grupo, nunca nos dois', () => {
    const sem = risco({ risco: 'Sem ação' });
    const pronto = risco({ risco: 'Pronto' });
    const { onAbrirRisco } = montar([sem], []);
    const faixa = screen.getByRole('note');
    expect(screen.getAllByRole('button', { name: /Criar plano de ação/ })).toEqual([within(faixa).getByRole('button', { name: 'Criar plano de ação' })]);
    fireEvent.click(within(faixa).getByRole('button', { name: 'Criar plano de ação' }));
    expect(onAbrirRisco).toHaveBeenCalledWith(sem.id, 'tratamento');
    cleanup();

    // Com risco pronto para fechar, a faixa é dele e o grupo guarda o seu botão.
    montar([sem, pronto], [acao({ risco_id: pronto.id, status: 'concluida' })]);
    expect(within(screen.getByRole('note')).getByRole('button').textContent).toBe('Fechar o risco');
    expect(within(screen.getByRole('region', { name: 'Sem tratamento' })).getByRole('button', { name: /Criar plano de ação/ })).toBeTruthy();
  });

  it('sem nada esperando decisão, não há faixa', () => {
    const a = risco();
    montar([a], [acao({ risco_id: a.id })]);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByTestId('sub').textContent).toBe('Cada risco mapeado no estado em que pede decisão: fechar, tratar ou acompanhar.');
  });

  it('sem risco nenhum, o convite usa o mesmo verbo do cabeçalho', () => {
    const onAddRow = vi.fn();
    montar([], [], { onAddRow });
    fireEvent.click(screen.getByRole('button', { name: '+ Novo risco' }));
    expect(onAddRow).toHaveBeenCalledTimes(1);
  });

  it('Faltam dados conta só os mapeados', () => {
    const a = risco({ probab: null, impact: null, responsavel: 'X', exposicao_rs: 10 });
    const b = risco({ resposta: '' });
    montar([a, b, risco({ risco: '' })], []);
    const painel = screen.getByLabelText('Faltam dados');
    expect(within(painel).getByText('Nota P × I').parentElement?.textContent).toContain('1/2');
    expect(within(painel).getByText('Resposta escolhida').parentElement?.textContent).toContain('1/2');
    expect(within(painel).getByText('Dono do risco').parentElement?.textContent).toContain('1/2');
    expect(within(painel).getByText('Exposição em R$').parentElement?.textContent).toContain('1/2');
  });
});
