// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredRiskRecord, StoredTask } from '../../types';
import { buildTaskRows } from '../../lib/taskRows';
import { agruparPorDono } from '../../lib/agrupamentoDono';
import { agruparListaPorFila } from '../../lib/agrupamentoFila';
import { agruparPorFrente } from '../../lib/agrupamentoFrente';
import { montarSemana } from '../../lib/minhaSemana';
import { ListaTarefas, type ListaTarefasProps } from './ListaTarefas';
import { CriarEmLinhaContext, type CriarEmLinha } from './criarEmLinha';
import { EscolherAgoraContext } from './escolherAgora';

afterEach(cleanup);

function tarefa(p: Partial<StoredTask>): StoredTask {
  return {
    id: 't', tipo: '', tarefa: 'Tarefa', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [],
    ...p,
  };
}

const PESSOAS = [
  { id: 'p1', nome: 'João Fernando', ativo: true },
  { id: 'p2', nome: 'Hugo Braga', ativo: true },
] as unknown as Pessoa[];

const ROWS = buildTaskRows([
  tarefa({ id: 'a', tarefa: 'Plano de excessos', dono_id: 'p1' }),
  tarefa({ id: 'b', tarefa: 'Calendarização', dono_id: 'p2', prazo: '2026-01-01' }),
  tarefa({ id: 'c', tarefa: 'Ruptura CD10', dono_id: null }),
], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });

const nada = () => {};
const gravou = () => Promise.resolve(true);

type Props = Partial<Omit<ListaTarefasProps, 'fechados' | 'onToggleGrupo'>> & {
  /** Com um recorte ligado os grupos não recolhem. */
  recortada?: boolean;
};

function Lista({ por = 'nenhum', rows = ROWS, recortada = false, ...p }: Props) {
  const [fechados, setFechados] = useState<string[]>([]);
  const grupos = por === 'responsavel' ? agruparPorDono(rows, PESSOAS, rows) : por === 'fila' ? agruparListaPorFila(rows) : null;
  return (
    <ListaTarefas
      rows={rows} grupos={grupos} por={por} density="comfortable" pessoas={PESSOAS}
      fechados={fechados}
      onToggleGrupo={recortada ? undefined : id => setFechados(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]))}
      onOpen={nada} onToggleConcluida={nada} onFila={nada} onDono={nada} onPrazo={gravou} onStatus={nada}
      {...p}
    />
  );
}

const lista = () => within(screen.getByRole('region', { name: 'Tarefas' }));
/** O cabeçalho das colunas, na ordem da tela. */
const colunas = () => [...document.querySelectorAll('.rol-colunas > *')].map(c => c.textContent?.trim()).filter(Boolean);
/** A faixa inteira do grupo: o botão é só o nome; contagem, vagas e alertas moram ao lado. */
const faixa = (nome: RegExp | string) => lista().getByRole('button', { name: nome }).closest('.faixa-grupo') as HTMLElement;
const faixas = () => [...document.querySelectorAll('.faixa-grupo')].map(f => f.textContent ?? '');

describe('Lista agrupada por responsável', () => {
  it('uma faixa por pessoa, atrasadas primeiro e "Sem dono" por último', () => {
    render(<Lista por="responsavel" />);
    expect(faixas()).toEqual([
      expect.stringContaining('Hugo Braga'),
      expect.stringContaining('João Fernando'),
      expect.stringContaining('Sem dono'),
    ]);
    expect(faixas()[0]).toContain('1 atrasada');
  });

  it('o cabeçalho é o das pessoas, que é o que a tela compara', () => {
    render(<Lista por="responsavel" />);
    expect(colunas()).toEqual(['Pessoa', 'Agora', 'Atrasadas', 'Sem prazo', 'Tarefas']);
  });

  it('recolher esconde só as linhas daquele grupo', () => {
    render(<Lista por="responsavel" />);
    fireEvent.click(lista().getByRole('button', { name: /Hugo Braga/ }));
    expect(lista().queryByRole('button', { name: 'Editar tarefa: Calendarização' })).toBeNull();
    expect(lista().getByRole('button', { name: 'Editar tarefa: Plano de excessos' })).toBeTruthy();
    expect(lista().getByRole('button', { name: /Hugo Braga/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('os números da pessoa são os mesmos com o grupo aberto ou recolhido', () => {
    render(<Lista por="responsavel" />);
    expect(faixa(/João Fernando/).textContent).toContain('1 sem prazo');
    fireEvent.click(lista().getByRole('button', { name: /João Fernando/ }));
    expect(faixa(/João Fernando/).textContent).toContain('1 sem prazo');
  });

  it('"Dar um dono" abre o grupo Sem dono; "Ver semana" só para quem tem uma', () => {
    const abrir = vi.fn();
    render(<Lista por="responsavel" verSemana={{ tem: id => id === 'p2', abrir }} />);
    fireEvent.click(lista().getByRole('button', { name: 'Ver a semana de Hugo Braga' }));
    expect(abrir).toHaveBeenCalledWith('p2');
    expect(lista().queryByRole('button', { name: 'Ver a semana de João Fernando' })).toBeNull();
    fireEvent.click(lista().getByRole('button', { name: /Sem dono/, expanded: true }));
    fireEvent.click(lista().getByRole('button', { name: 'Dar um dono →' }));
    expect(lista().getByRole('combobox', { name: 'Declarar dono de: Ruptura CD10' })).toBeTruthy();
    expect(document.activeElement).toBe(lista().getByRole('button', { name: /Sem dono/, expanded: true }));
  });

  it('com um recorte ligado a faixa é só título: recolher seria um segundo filtro', () => {
    render(<Lista por="responsavel" recortada />);
    expect(lista().getByRole('group', { name: 'Hugo Braga' })).toBeTruthy();
    expect(lista().queryByRole('button', { expanded: true })).toBeNull();
    expect(lista().getAllByRole('button', { name: /^Editar tarefa/ })).toHaveLength(3);
  });

  it('sem agrupar, é a lista corrida, com fila, prazo e responsável', () => {
    render(<Lista />);
    expect(colunas()).toEqual(['Tarefa', 'Fila', 'Prazo', 'Responsável']);
    expect(faixas()).toEqual([]);
    expect(lista().getAllByRole('button', { name: /^Editar tarefa/ })).toHaveLength(3);
  });

  it('ficha inativa que ainda segura trabalho aparece com o aviso', () => {
    const pessoas = [{ ...PESSOAS[0], ativo: false }] as Pessoa[];
    const rows = buildTaskRows([tarefa({ id: 'a', dono_id: 'p1' })], { riscos: [], iniciativas: [], pessoas, hoje: '2026-11-23' });
    render(<Lista por="responsavel" rows={rows} grupos={agruparPorDono(rows, pessoas, rows)} />);
    expect(faixa(/João Fernando/).textContent).toContain('inativa');
  });
});

const RISCO_CRITICO = { id: 'rc', risco: 'Ruptura', probab: 4, impact: 4 } as unknown as StoredRiskRecord;

function linhasDe(tasks: StoredTask[]) {
  return buildTaskRows(tasks, { riscos: [RISCO_CRITICO], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });
}

describe('fila na linha', () => {
  it('excluir não mora na linha, só no formulário', () => {
    render(<Lista />);
    expect(lista().queryByRole('button', { name: /^Excluir tarefa/ })).toBeNull();
  });

  it('cada linha mostra a fila da tarefa num seletor', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Plano de excessos', dono_id: 'p1', fila: 'agora' }),
      tarefa({ id: 'b', tarefa: 'Calendarização', dono_id: 'p2', fila: 'proximo' }),
    ]);
    render(<Lista rows={rows} />);
    expect((lista().getByRole('combobox', { name: 'Fila de: Plano de excessos' }) as HTMLSelectElement).value).toBe('agora');
    expect((lista().getByRole('combobox', { name: 'Fila de: Calendarização' }) as HTMLSelectElement).value).toBe('proximo');
  });

  it('trocar a fila avisa quem grava, com o índice da tarefa e a faixa nova', () => {
    const onFila = vi.fn();
    render(<Lista onFila={onFila} />);
    fireEvent.change(lista().getByRole('combobox', { name: 'Fila de: Calendarização' }), { target: { value: 'agora' } });
    expect(onFila).toHaveBeenCalledWith(1, 'agora');
  });

  it('se o servidor recusar (422), o seletor volta à faixa de antes', async () => {
    // A tela não troca por conta própria: só o dado confirmado muda a linha.
    const onFila = vi.fn().mockResolvedValue(false);
    render(<Lista onFila={onFila} />);
    const seletor = lista().getByRole('combobox', { name: 'Fila de: Calendarização' }) as HTMLSelectElement;
    expect(seletor.value).toBe('depois');
    fireEvent.change(seletor, { target: { value: 'agora' } });
    await Promise.resolve();
    expect(onFila).toHaveBeenCalledTimes(1);
    expect(seletor.value).toBe('depois');
  });

  it('o seletor não abre o modal da linha', () => {
    const onOpen = vi.fn();
    render(<Lista onOpen={onOpen} />);
    fireEvent.click(lista().getByRole('combobox', { name: 'Fila de: Calendarização' }));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('o ⋯ move de fila e muda o status; a encerrada não tem o que mover', () => {
    const onFila = vi.fn();
    const onStatus = vi.fn();
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Aberta', dono_id: 'p1' }),
      tarefa({ id: 'b', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' }),
    ]);
    render(<Lista rows={rows} onFila={onFila} onStatus={onStatus} />);
    fireEvent.click(lista().getByRole('button', { name: 'Mover tarefa: Aberta' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Próximo' }));
    expect(onFila).toHaveBeenCalledWith(0, 'proximo');
    fireEvent.click(lista().getByRole('button', { name: 'Mover tarefa: Aberta' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Em andamento' }));
    expect(onStatus).toHaveBeenCalledWith(0, 'Em andamento');
    expect(lista().queryByRole('button', { name: 'Mover tarefa: Feita' })).toBeNull();
  });

  it('com o foco no nome, 1 · 2 · 3 movem a fila, como no Quadro', () => {
    const onFila = vi.fn();
    render(<Lista onFila={onFila} />);
    const nome = lista().getByRole('button', { name: 'Editar tarefa: Calendarização' });
    fireEvent.keyDown(nome, { key: '3' });
    expect(onFila).not.toHaveBeenCalled();
    fireEvent.keyDown(nome, { key: '2', ctrlKey: true });
    expect(onFila).not.toHaveBeenCalled();
    fireEvent.keyDown(nome, { key: '2' });
    expect(onFila).toHaveBeenCalledWith(1, 'proximo');
  });

  it('tarefa concluída está fora da fila: sem seletor', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' })]);
    render(<Lista rows={rows} />);
    expect(lista().queryByRole('combobox', { name: /Fila de: Feita/ })).toBeNull();
  });
});

describe('sinais na linha', () => {
  it('"vence em N d" sob a data, e o chip de risco crítico ao lado do nome', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Perto', dono_id: 'p1', prazo: '2026-11-26' }),
      tarefa({ id: 'b', tarefa: 'Mitigar', dono_id: 'p1', risco_id: 'rc' }),
      tarefa({ id: 'c', tarefa: 'Calma', dono_id: 'p1', prazo: '2026-12-30' }),
    ]);
    render(<Lista rows={rows} />);
    expect(lista().getAllByText('vence em 3 d')).toHaveLength(1);
    expect(lista().getAllByText('risco crítico')).toHaveLength(1);
  });

  it('a mitigação leva o nome do risco, com link para ele; a tarefa livre não ganha selo', () => {
    const onOpen = vi.fn();
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Mitigar', dono_id: 'p1', risco_id: 'rc' }),
      tarefa({ id: 'b', tarefa: 'Livre', dono_id: 'p1' }),
    ]);
    render(<Lista rows={rows} onOpen={onOpen} />);
    expect(lista().getAllByText('Ruptura')).toHaveLength(1);
    const risco = lista().getByRole('link', { name: 'Risco' });
    expect(risco.closest('.tf-linha')!.getAttribute('data-tarefa-id')).toBe('a');
    expect(risco.getAttribute('href')).toContain('risco=rc');
    // O link é dele: não abre o formulário da tarefa por baixo.
    fireEvent.click(risco);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('atrasada diz por extenso há quanto venceu', () => {
    const rows = linhasDe([tarefa({ id: 'a', dono_id: 'p1', prazo: '2026-11-13' })]);
    render(<Lista rows={rows} />);
    // O número de dias vem do relógio de hoje; o que não muda é a frase.
    expect(lista().getByText(/^venceu há \d+ dias$/).getAttribute('data-alerta')).toBe('true');
    expect(lista().queryByText(/^vence /)).toBeNull();
  });
});

describe('Lista agrupada por fila', () => {
  const rows = () => linhasDe([
    tarefa({ id: 'a', tarefa: 'Depois 1', dono_id: 'p1', fila: 'depois' }),
    tarefa({ id: 'b', tarefa: 'Agora 1', dono_id: 'p1', fila: 'agora' }),
    tarefa({ id: 'c', tarefa: 'Sem dono no Próximo', dono_id: null, fila: 'proximo' }),
    tarefa({ id: 'd', tarefa: 'Próximo urgente', dono_id: 'p2', fila: 'proximo', prazo: '2026-11-01' }),
    tarefa({ id: 'e', tarefa: 'Feita', dono_id: 'p2', fila: 'agora', status: 'Concluída' }),
  ]);

  it('seções Agora · Próximo · Depois, com a contagem na tela, e as encerradas no fim', () => {
    render(<Lista por="fila" rows={rows()} />);
    expect(faixas()).toEqual([
      expect.stringContaining('Agora'),
      expect.stringContaining('Próximo'),
      expect.stringContaining('Depois'),
      expect.stringContaining('Encerradas'),
    ]);
    expect(faixas()[1]).toContain('2 tarefas');
    expect(faixas()[1]).toContain('1 atrasada');
    expect(faixas()[1]).toContain('1 sem dono');
  });

  it('dentro da faixa, o que tem sinal vem primeiro', () => {
    render(<Lista por="fila" rows={rows()} />);
    const nomes = lista().getAllByRole('button', { name: /^Editar tarefa/ }).map(b => b.getAttribute('aria-label'));
    expect(nomes.indexOf('Editar tarefa: Próximo urgente')).toBeLessThan(nomes.indexOf('Editar tarefa: Sem dono no Próximo'));
  });

  it('tira a coluna Fila, que a faixa já diz, e mantém o Responsável', () => {
    render(<Lista por="fila" rows={rows()} />);
    expect(colunas()).toEqual(['Tarefa', 'Prazo', 'Responsável']);
    expect(lista().queryByRole('combobox', { name: /^Fila de/ })).toBeNull();
  });

  it('a faixa do Agora diz quem passou das 3 vagas, e o nome abre "Escolher 3"', () => {
    const escolher = vi.fn();
    const excesso = [{ id: 'p2', nome: 'Hugo Braga', n: 9 }, { id: 'p9', nome: 'Gabriel', n: 4 }];
    render(
      <EscolherAgoraContext.Provider value={escolher}>
        <Lista por="fila" rows={rows()} excesso={excesso} />
      </EscolherAgoraContext.Provider>,
    );
    expect(faixas()[0]).toContain('Hugo Braga 9 de 3 · Escolher 3');
    expect(faixas()[0]).toContain('Gabriel 4 de 3 · Escolher 3');
    expect(faixas()[1]).not.toContain('Escolher');
    fireEvent.click(lista().getByRole('button', { name: 'Escolher as 3 tarefas do Agora de Gabriel, que tem 4' }));
    expect(escolher).toHaveBeenCalledWith('p9');
  });

  it('as atrasadas saem da faixa quando o título já deu o mesmo número', () => {
    render(<Lista por="fila" rows={rows()} atrasadasNoTitulo={1} />);
    expect(faixas()[1]).not.toContain('atrasada');
    cleanup();
    render(<Lista por="fila" rows={rows()} atrasadasNoTitulo={2} />);
    expect(faixas()[1]).toContain('1 atrasada');
  });

  it('Próximo diz o que vence logo', () => {
    render(<Lista por="fila" rows={linhasDe([
      tarefa({ id: 'h', dono_id: 'p1', fila: 'proximo', prazo: '2026-11-23' }),
      tarefa({ id: 'i', dono_id: 'p1', fila: 'proximo', prazo: '2026-11-25' }),
      tarefa({ id: 'j', dono_id: 'p1', fila: 'proximo', prazo: '2027-01-25' }),
    ])} />);
    expect(faixas()[0]).toContain('1 vence hoje · 1 em 2 dias');
  });

  it('recolher uma faixa esconde só as linhas dela', () => {
    render(<Lista por="fila" rows={rows()} />);
    fireEvent.click(lista().getByRole('button', { name: /^Depois/ }));
    expect(lista().queryByRole('button', { name: 'Editar tarefa: Depois 1' })).toBeNull();
    expect(lista().getByRole('button', { name: 'Editar tarefa: Agora 1' })).toBeTruthy();
  });

  it('tarefa sem dono oferece "Declarar dono" na linha, e a escolha vai para quem grava', () => {
    const onDono = vi.fn();
    render(<Lista por="fila" rows={rows()} onDono={onDono} />);
    const declarar = lista().getByRole('combobox', { name: 'Declarar dono de: Sem dono no Próximo' });
    fireEvent.change(declarar, { target: { value: 'p2' } });
    // O índice é o da tarefa no quadro (a terceira).
    expect(onDono).toHaveBeenCalledWith(2, 'p2');
    // Quem já tem dono não oferece.
    expect(lista().queryByRole('combobox', { name: /Declarar dono de: Agora 1/ })).toBeNull();
  });
});

describe('faixa por pessoa — vagas do Agora', () => {
  it('um quadradinho por vaga e o número escrito, também quando enche', () => {
    const parcial = linhasDe([
      tarefa({ id: 'a', dono_id: 'p1', fila: 'agora' }),
      tarefa({ id: 'b', dono_id: 'p2', fila: 'agora' }),
      tarefa({ id: 'c', dono_id: 'p2', fila: 'agora' }),
      tarefa({ id: 'd', dono_id: 'p2', fila: 'agora' }),
    ]);
    render(<Lista por="responsavel" rows={parcial} />);
    const joao = within(faixa(/João Fernando/)).getByLabelText('Agora: 1 de 3 vagas ocupadas');
    const hugo = within(faixa(/Hugo Braga/)).getByLabelText('Agora cheio: 3 de 3');
    expect(joao.textContent).toContain('1 de 3');
    expect(joao.querySelectorAll('[data-cheia]')).toHaveLength(1);
    expect(hugo.textContent).toContain('3 de 3');
    expect(hugo.querySelectorAll('[data-cheia]')).toHaveLength(3);
  });

  it('o grupo "Sem dono" não tem vaga, e a declaração de dono mora na linha', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Órfã', dono_id: null })]);
    render(<Lista por="responsavel" rows={rows} />);
    expect(within(faixa(/Sem dono/)).queryByLabelText(/Agora/)).toBeNull();
    expect(lista().getByRole('combobox', { name: 'Declarar dono de: Órfã' })).toBeTruthy();
  });
});

describe('linha da tarefa', () => {
  it('o botão de concluir mostra o estado pela forma: atrasada vence andamento', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Em curso', dono_id: 'p1', status: 'Em andamento', prazo: '2026-12-31' }),
      tarefa({ id: 'b', tarefa: 'Vencida', dono_id: 'p1', status: 'Em andamento', prazo: '2026-11-01' }),
      tarefa({ id: 'c', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' }),
    ]);
    render(<Lista rows={rows} />);
    const estado = (nome: RegExp) => lista().getByRole('button', { name: nome }).getAttribute('data-estado');
    expect(estado(/Concluir tarefa: Em curso/)).toBe('em_andamento');
    expect(estado(/Concluir tarefa: Vencida/)).toBe('atrasada');
    expect(estado(/Reabrir tarefa: Feita/)).toBe('concluida');
  });

  it('sob o nome, uma linha só: frente e detalhe', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Plano', tipo: 'Melhoria de processo', detalhes: 'Revisar a régua do CD10' })]);
    render(<Lista rows={rows} />);
    const apoio = lista().getByText('Revisar a régua do CD10').parentElement!;
    expect(apoio.textContent).toBe('Melhoria de processoRevisar a régua do CD10');
  });

  it('agrupada por frente, a linha não repete a frente', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Plano', tipo: 'Compras' })]);
    render(<Lista por="frente" grupos={agruparPorFrente(rows)} rows={rows} />);
    expect(lista().getAllByText('Compras')).toHaveLength(1);
  });

  it('na Semana, a linha fora do Agora diz a fila', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'No Agora', dono_id: 'p1', fila: 'agora' }),
      tarefa({ id: 'b', tarefa: 'Perto', dono_id: 'p1', fila: 'proximo', prazo: '2026-11-26' }),
    ]);
    render(<Lista por="semana" grupos={montarSemana(rows, 'p1')} rows={rows} />);
    expect(colunas()).toEqual(['Tarefa', 'Prazo']);
    expect(lista().getAllByText('Próximo')).toHaveLength(1);
    expect(lista().getAllByText('Agora')).toHaveLength(1);
  });

  it('o nome é o botão de editar; o clique no resto da linha faz o mesmo', () => {
    const onOpen = vi.fn();
    render(<Lista onOpen={onOpen} />);
    const nome = lista().getByRole('button', { name: 'Editar tarefa: Plano de excessos' });
    fireEvent.click(nome);
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.click(nome.closest('.rol-linha')!);
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenLastCalledWith(0);
  });
});

describe('ordem', () => {
  it('Prazo e Fila ordenam pelo cabeçalho, que diz a ordem ligada', () => {
    const onSort = vi.fn();
    const { rerender } = render(<Lista onSort={onSort} />);
    const botao = (nome: RegExp) => lista().getByRole('button', { name: nome });
    expect(botao(/^Ordenar por prazo/).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(botao(/^Ordenar por prazo/));
    expect(onSort).toHaveBeenCalledWith('prazo');
    fireEvent.click(botao(/^Ordenar por fila/));
    expect(onSort).toHaveBeenLastCalledWith('fila');
    rerender(<Lista onSort={onSort} sortKey="prazo" sortDir="desc" />);
    expect(botao(/^Ordenar por prazo/).getAttribute('aria-pressed')).toBe('true');
    expect(botao(/^Ordenar por prazo/).textContent).toBe('Prazo ▼');
  });
});

describe('criar pela faixa do grupo', () => {
  const contexto = (criar = vi.fn().mockResolvedValue(null)): CriarEmLinha => ({
    presetDoGrupo: g => (g.id === 'encerradas' ? null : { fila: 'proximo', dono_id: 'p1', tipo: '' }),
    criar, pessoas: [],
  });
  const comContexto = (ctx: CriarEmLinha) => (
    <CriarEmLinhaContext.Provider value={ctx}>
      <Lista por="fila" rows={linhasDe([
        tarefa({ id: 'a', tarefa: 'No Depois', dono_id: 'p1' }),
        tarefa({ id: 'e', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' }),
      ])} />
    </CriarEmLinhaContext.Provider>
  );

  it('"+ Nova" num grupo recolhido abre o grupo e o formulário; quem não aceita não oferece', () => {
    render(comContexto(contexto()));
    fireEvent.click(lista().getByRole('button', { name: /^Depois/ }));
    expect(lista().queryByRole('button', { name: 'Editar tarefa: No Depois' })).toBeNull();
    fireEvent.click(lista().getByRole('button', { name: 'Nova tarefa em Depois' }));
    expect(lista().getByRole('form', { name: 'Nova tarefa em Depois' })).toBeTruthy();
    expect(lista().getByRole('button', { name: 'Editar tarefa: No Depois' })).toBeTruthy();
    expect(lista().queryByRole('button', { name: 'Nova tarefa em Encerradas' })).toBeNull();
  });

  it('recolher o grupo com o formulário aberto não o deixa de tocaia', () => {
    render(comContexto(contexto()));
    fireEvent.click(lista().getByRole('button', { name: 'Nova tarefa em Depois' }));
    fireEvent.click(lista().getByRole('button', { name: /^Depois/ }));
    fireEvent.click(lista().getByRole('button', { name: /^Depois/ }));
    expect(lista().queryByRole('form')).toBeNull();
  });
});

describe('definir prazo na linha', () => {
  it('sem prazo se define, com prazo se muda, encerrada só lê', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' }),
      tarefa({ id: 'b', tarefa: 'Com data', dono_id: 'p1', prazo: '2026-12-31' }),
      tarefa({ id: 'c', tarefa: 'Encerrada', dono_id: 'p1', status: 'Concluída' }),
    ]);
    render(<Lista rows={rows} />);
    expect(lista().getByRole('button', { name: 'Definir prazo de: Sem data' })).toBeTruthy();
    expect(lista().queryByRole('button', { name: 'Definir prazo de: Com data' })).toBeNull();
    expect(lista().getByRole('button', { name: 'Mudar prazo de: Com data, hoje 31/12/26' })).toBeTruthy();
    expect(lista().queryByRole('button', { name: /prazo de: Encerrada/ })).toBeNull();
  });

  it('sobre uma data que existe, digitar não grava: só "Salvar" ou Enter', async () => {
    const onPrazo = vi.fn().mockResolvedValue(true);
    const onOpen = vi.fn();
    render(<Lista rows={linhasDe([tarefa({ id: 'a', tarefa: 'Com data', dono_id: 'p1', prazo: '2026-12-31' })])} onPrazo={onPrazo} onOpen={onOpen} />);
    const mudar = () => lista().getByRole('button', { name: /^Mudar prazo de: Com data/ });
    fireEvent.click(mudar());
    const campo = lista().getByLabelText('Prazo de Com data') as HTMLInputElement;
    expect(campo.value).toBe('2026-12-31');
    fireEvent.change(campo, { target: { value: '2026-12-01' } });
    fireEvent.change(campo, { target: { value: '2026-12-15' } });
    expect(onPrazo).not.toHaveBeenCalled();
    fireEvent.click(lista().getByRole('button', { name: 'Salvar' }));
    expect(onPrazo).toHaveBeenCalledWith(0, '2026-12-15');
    await waitFor(() => expect(document.activeElement).toBe(mudar()));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('a lista relida no meio não passa o rascunho para outra tarefa', () => {
    const onPrazo = vi.fn().mockResolvedValue(true);
    const antes = tarefa({ id: 'z', tarefa: 'Primeira', dono_id: 'p1', prazo: '2026-12-31' });
    const a = tarefa({ id: 'a', tarefa: 'Alfa', dono_id: 'p1', prazo: '2026-12-31' });
    const b = tarefa({ id: 'b', tarefa: 'Beta', dono_id: 'p1', prazo: '2026-12-31' });
    const { rerender } = render(<Lista rows={linhasDe([antes, a, b])} onPrazo={onPrazo} />);
    fireEvent.click(lista().getByRole('button', { name: /^Mudar prazo de: Alfa/ }));
    fireEvent.change(lista().getByLabelText('Prazo de Alfa'), { target: { value: '2026-12-15' } });
    rerender(<Lista rows={linhasDe([a, b])} onPrazo={onPrazo} />);
    expect((lista().getByLabelText('Prazo de Alfa') as HTMLInputElement).value).toBe('2026-12-15');
    fireEvent.click(lista().getByRole('button', { name: 'Salvar' }));
    expect(onPrazo).toHaveBeenCalledWith(0, '2026-12-15');
  });

  it('prazo mudado por outra pessoa no meio: vai a versão da abertura, e a recusa devolve o foco', async () => {
    const onPrazo = vi.fn().mockResolvedValue(false);
    const a = tarefa({ id: 'a', tarefa: 'Alfa', dono_id: 'p1', prazo: '2026-12-31', version: 3 });
    const { rerender } = render(<Lista rows={linhasDe([a])} onPrazo={onPrazo} />);
    fireEvent.click(lista().getByRole('button', { name: /^Mudar prazo de: Alfa/ }));
    rerender(<Lista rows={linhasDe([{ ...a, prazo: '2027-01-15', version: 4 }])} onPrazo={onPrazo} />);
    const campo = lista().getByLabelText('Prazo de Alfa');
    fireEvent.change(campo, { target: { value: '2026-12-20' } });
    fireEvent.click(lista().getByRole('button', { name: 'Salvar' }));
    expect(onPrazo).toHaveBeenCalledWith(0, '2026-12-20', 3);
    await waitFor(() => expect(document.activeElement).toBe(campo));
    // Avisada, a segunda tentativa vale sobre o que está na tela.
    fireEvent.click(lista().getByRole('button', { name: 'Salvar' }));
    expect(onPrazo).toHaveBeenLastCalledWith(0, '2026-12-20');
  });

  it('Esc desiste da mudança e devolve o foco à data', () => {
    const onPrazo = vi.fn();
    render(<Lista rows={linhasDe([tarefa({ id: 'a', tarefa: 'Com data', dono_id: 'p1', prazo: '2026-12-31' })])} onPrazo={onPrazo} />);
    fireEvent.click(lista().getByRole('button', { name: /^Mudar prazo de/ }));
    fireEvent.change(lista().getByLabelText('Prazo de Com data'), { target: { value: '2026-12-15' } });
    fireEvent.keyDown(lista().getByLabelText('Prazo de Com data'), { key: 'Escape' });
    expect(document.activeElement).toBe(lista().getByRole('button', { name: /^Mudar prazo de/ }));
    expect(onPrazo).not.toHaveBeenCalled();
  });

  it('abre na célula e o atalho grava a data sem abrir o modal', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 10)); // quarta
    try {
      const onPrazo = vi.fn().mockResolvedValue(true);
      const onOpen = vi.fn();
      const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' })]);
      render(<Lista rows={rows} onPrazo={onPrazo} onOpen={onOpen} />);
      fireEvent.click(lista().getByRole('button', { name: 'Definir prazo de: Sem data' }));
      const grupo = lista().getByRole('group', { name: 'Prazo de: Sem data' });
      expect(within(grupo).getByLabelText('Prazo de Sem data')).toBeTruthy();
      fireEvent.click(within(grupo).getByRole('button', { name: 'Sexta' }));
      expect(onPrazo).toHaveBeenCalledWith(0, '2026-12-18');
      expect(onOpen).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('recusado, o campo continua aberto para tentar de novo', async () => {
    const onPrazo = vi.fn().mockResolvedValue(false);
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' })]);
    render(<Lista rows={rows} onPrazo={onPrazo} />);
    fireEvent.click(lista().getByRole('button', { name: 'Definir prazo de: Sem data' }));
    fireEvent.click(within(lista().getByRole('group', { name: 'Prazo de: Sem data' })).getByRole('button', { name: 'Hoje' }));
    await waitFor(() => expect(onPrazo).toHaveBeenCalled());
    await waitFor(() => expect((lista().getByLabelText('Prazo de Sem data') as HTMLInputElement).disabled).toBe(false));
    expect(lista().getByRole('group', { name: 'Prazo de: Sem data' })).toBeTruthy();
  });

  it('digitar a data só grava com o ano inteiro', () => {
    const onPrazo = vi.fn().mockResolvedValue(true);
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' })]);
    render(<Lista rows={rows} onPrazo={onPrazo} />);
    fireEvent.click(lista().getByRole('button', { name: 'Definir prazo de: Sem data' }));
    const campo = lista().getByLabelText('Prazo de Sem data');
    fireEvent.change(campo, { target: { value: '0202-12-18' } });
    expect(onPrazo).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: '2026-12-18' } });
    expect(onPrazo).toHaveBeenCalledWith(0, '2026-12-18');
  });
});

describe('trecho da busca', () => {
  const rows = () => linhasDe([
    tarefa({ id: 'a', tarefa: 'Pedido DRYLOCK', dono_id: 'p1', detalhes: 'Primeira linha', obs: 'ajustar lead time do CD10' }),
    tarefa({ id: 'b', tarefa: 'Revisar lead time', dono_id: 'p1', detalhes: 'Outra coisa' }),
  ]);

  it('termo fora do título: a linha mostra o campo e marca o termo no lugar do detalhe', () => {
    render(<Lista rows={rows()} busca="lead" />);
    const marcas = lista().getAllByText('lead', { selector: 'mark' });
    expect(marcas).toHaveLength(1);
    expect(marcas[0].closest('small')?.textContent).toContain('Observações:');
    expect(lista().queryByText('Primeira linha')).toBeNull();
  });

  it('termo no título: fica o detalhe de sempre', () => {
    render(<Lista rows={rows()} busca="lead" />);
    expect(lista().getByText('Outra coisa')).toBeTruthy();
  });

  it('o tipo chama-se Frente, como no resto da aba', () => {
    render(<Lista rows={linhasDe([tarefa({ id: 'a', tarefa: 'Pedido', tipo: 'Compras' })])} busca="compr" />);
    expect(lista().getByText('Compr', { selector: 'mark' }).closest('small')?.textContent).toBe('Frente: Compras');
  });
});
