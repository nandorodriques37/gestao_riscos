// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredRiskRecord, StoredTask } from '../../types';
import { buildTaskRows } from '../../lib/taskRows';
import { agruparPorDono } from '../../lib/agrupamentoDono';
import { agruparListaPorFila } from '../../lib/agrupamentoFila';
import type { Fila } from '../../lib/filaTarefas';
import { TarefasTable } from './TarefasTable';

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

interface TabelaProps {
  agrupada?: boolean;
  porFila?: boolean;
  rows?: typeof ROWS;
  onFila?: (idx: number, fila: Fila) => void | Promise<unknown>;
  onDono?: (idx: number, pessoaId: string) => void | Promise<unknown>;
  onPrazo?: (idx: number, prazo: string) => Promise<boolean>;
  onOpenEdit?: (idx: number) => void;
  busca?: string;
}

function Tabela({
  agrupada = false, porFila = false, rows = ROWS, onFila = nada, onDono = nada, onPrazo = gravou, onOpenEdit = nada, busca = '',
}: TabelaProps) {
  const [fechados, setFechados] = useState<string[]>([]);
  const grupos = agrupada ? agruparPorDono(rows, PESSOAS, rows) : porFila ? agruparListaPorFila(rows) : null;
  return (
    <TarefasTable
      rows={rows}
      colWidths={{}}
      onColWidthChange={nada}
      sortKey="fila"
      sortDir="asc"
      onSort={nada}
      onOpenEdit={onOpenEdit}
      onToggleConcluida={nada}
      onPrazo={onPrazo}
      busca={busca}
      density="compact"
      grupos={grupos}
      porResponsavel={agrupada}
      fechados={fechados}
      onToggleGrupo={id => setFechados(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]))}
      onFila={onFila}
      onDono={onDono}
      pessoas={PESSOAS}
    />
  );
}

/** Só a tabela: os cartões do celular também estão no DOM. */
const tabela = () => within(screen.getByRole('table'));

/** A faixa inteira do grupo: o botão é só o nome; contagem, vagas e alertas moram ao lado. */
const faixa = (botao: HTMLElement) => botao.closest('.faixa-grupo') as HTMLElement;

describe('Lista agrupada por responsável', () => {
  it('mostra um cabeçalho por pessoa, atrasadas primeiro e "Sem dono" por último', () => {
    render(<Tabela agrupada />);
    const grupos = tabela().getAllByRole('button', { expanded: true }).map(faixa);
    expect(grupos.map(b => b.textContent)).toEqual([
      expect.stringContaining('Hugo Braga'),
      expect.stringContaining('João Fernando'),
      expect.stringContaining('Sem dono'),
    ]);
    expect(grupos[0].textContent).toContain('1 atrasada');
  });

  it('tira a coluna Responsável — o grupo já diz quem é', () => {
    render(<Tabela agrupada />);
    expect(tabela().queryByRole('columnheader', { name: /Responsável/ })).toBeNull();
  });

  it('recolher esconde só as linhas daquele grupo', () => {
    render(<Tabela agrupada />);
    fireEvent.click(tabela().getByRole('button', { name: /Hugo Braga/ }));
    expect(tabela().queryByRole('button', { name: 'Editar tarefa: Calendarização' })).toBeNull();
    expect(tabela().getByRole('button', { name: 'Editar tarefa: Plano de excessos' })).toBeTruthy();
    expect(tabela().getByRole('button', { name: /Hugo Braga/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('sem agrupar, é a tabela de sempre, com a coluna Responsável', () => {
    render(<Tabela />);
    expect(tabela().getByRole('columnheader', { name: /Responsável/ })).toBeTruthy();
    expect(tabela().queryByRole('button', { expanded: true })).toBeNull();
    expect(tabela().getAllByRole('button', { name: /^Editar tarefa/ })).toHaveLength(3);
  });
});

const RISCO_CRITICO = { id: 'rc', risco: 'Ruptura', probab: 4, impact: 4 } as unknown as StoredRiskRecord;

function linhasDe(tasks: StoredTask[]) {
  return buildTaskRows(tasks, { riscos: [RISCO_CRITICO], iniciativas: [], pessoas: PESSOAS, hoje: '2026-11-23' });
}

describe('coluna Fila', () => {
  it('colunas: Tarefa, Fila, Prazo e Responsável — sem Tipo, Status, GUT nem ×', () => {
    render(<Tabela />);
    const cabecalhos = tabela().getAllByRole('columnheader').map(c => c.textContent?.replace(/[▲▼]/g, '').trim());
    expect(cabecalhos.filter(Boolean)).toEqual(['Tarefa', 'Fila', 'Prazo', 'Responsável']);
    expect(tabela().queryByRole('button', { name: /^Excluir tarefa/ })).toBeNull();
  });

  it('cada linha mostra a fila da tarefa num seletor', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Plano de excessos', dono_id: 'p1', fila: 'agora' }),
      tarefa({ id: 'b', tarefa: 'Calendarização', dono_id: 'p2', fila: 'proximo' }),
    ]);
    render(<Tabela rows={rows} />);
    expect((tabela().getByRole('combobox', { name: 'Fila de: Plano de excessos' }) as HTMLSelectElement).value).toBe('agora');
    expect((tabela().getByRole('combobox', { name: 'Fila de: Calendarização' }) as HTMLSelectElement).value).toBe('proximo');
  });

  it('trocar a fila avisa quem grava, com o índice da tarefa e a faixa nova', () => {
    const onFila = vi.fn();
    render(<Tabela onFila={onFila} />);
    fireEvent.change(tabela().getByRole('combobox', { name: 'Fila de: Calendarização' }), { target: { value: 'agora' } });
    expect(onFila).toHaveBeenCalledWith(1, 'agora');
  });

  it('se o servidor recusar (422), o seletor volta à faixa de antes', async () => {
    // A tela não troca por conta própria: só o dado confirmado muda a linha.
    const onFila = vi.fn().mockResolvedValue(false);
    render(<Tabela onFila={onFila} />);
    const seletor = tabela().getByRole('combobox', { name: 'Fila de: Calendarização' }) as HTMLSelectElement;
    expect(seletor.value).toBe('depois');
    fireEvent.change(seletor, { target: { value: 'agora' } });
    await Promise.resolve();
    expect(onFila).toHaveBeenCalledTimes(1);
    expect(seletor.value).toBe('depois');
  });

  it('o seletor não abre o modal da linha', () => {
    const onOpen = vi.fn();
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'X', dono_id: 'p1' })]);
    render(
      <TarefasTable
        rows={rows} colWidths={{}} onColWidthChange={nada} sortKey="fila" sortDir="asc" onSort={nada}
        onOpenEdit={onOpen} onToggleConcluida={nada} density="compact"
        onFila={nada} onDono={nada} onPrazo={gravou} pessoas={PESSOAS}
      />,
    );
    fireEvent.click(tabela().getByRole('combobox', { name: 'Fila de: X' }));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('tarefa concluída está fora da fila: sem seletor', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' })]);
    render(<Tabela rows={rows} />);
    expect(tabela().queryByRole('combobox', { name: /Fila de: Feita/ })).toBeNull();
  });
});

describe('sinais na linha', () => {
  it('"vence em N d" ao lado do prazo, e o chip de risco crítico', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Perto', dono_id: 'p1', prazo: '2026-11-26' }),
      tarefa({ id: 'b', tarefa: 'Mitigar', dono_id: 'p1', risco_id: 'rc' }),
      tarefa({ id: 'c', tarefa: 'Calma', dono_id: 'p1', prazo: '2026-12-30' }),
    ]);
    render(<Tabela rows={rows} />);
    expect(tabela().getAllByText('vence em 3 d')).toHaveLength(1);
    expect(tabela().getAllByText('risco crítico')).toHaveLength(1);
  });

  it('atrasada marca o prazo e mostra o tamanho do atraso (+Nd)', () => {
    const rows = linhasDe([tarefa({ id: 'a', dono_id: 'p1', prazo: '2026-11-13' })]);
    render(<Tabela rows={rows} />);
    // O número de dias vem do relógio de hoje; o que não muda é a marca.
    expect(tabela().getByText(/^\+\d+d$/)).toBeTruthy();
    expect(tabela().queryByText(/^vence/)).toBeNull();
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
    render(<Tabela porFila rows={rows()} />);
    const cabecalhos = tabela().getAllByRole('button', { expanded: true }).map(b => faixa(b).textContent ?? '');
    expect(cabecalhos).toEqual([
      expect.stringContaining('Agora'),
      expect.stringContaining('Próximo'),
      expect.stringContaining('Depois'),
      expect.stringContaining('Encerradas'),
    ]);
    expect(cabecalhos[1]).toContain('2 tarefas');
    expect(cabecalhos[1]).toContain('1 atrasada');
    expect(cabecalhos[1]).toContain('1 sem dono');
  });

  it('dentro da faixa, o que tem sinal vem primeiro', () => {
    render(<Tabela porFila rows={rows()} />);
    const nomes = tabela().getAllByRole('button', { name: /^Editar tarefa/ }).map(b => b.getAttribute('aria-label'));
    expect(nomes.indexOf('Editar tarefa: Próximo urgente')).toBeLessThan(nomes.indexOf('Editar tarefa: Sem dono no Próximo'));
  });

  it('mantém a coluna Responsável (só o agrupamento por pessoa a tira)', () => {
    render(<Tabela porFila rows={rows()} />);
    expect(tabela().getByRole('columnheader', { name: /Responsável/ })).toBeTruthy();
  });

  it('recolher uma faixa esconde só as linhas dela', () => {
    render(<Tabela porFila rows={rows()} />);
    fireEvent.click(tabela().getByRole('button', { name: /^Depois/ }));
    expect(tabela().queryByRole('button', { name: 'Editar tarefa: Depois 1' })).toBeNull();
    expect(tabela().getByRole('button', { name: 'Editar tarefa: Agora 1' })).toBeTruthy();
  });

  it('tarefa sem dono oferece "Declarar dono" na linha, e a escolha vai para quem grava', () => {
    const onDono = vi.fn();
    render(<Tabela porFila rows={rows()} onDono={onDono} />);
    const declarar = tabela().getByRole('combobox', { name: 'Declarar dono de: Sem dono no Próximo' });
    fireEvent.change(declarar, { target: { value: 'p2' } });
    // O índice é o da tarefa no quadro (a terceira).
    expect(onDono).toHaveBeenCalledWith(2, 'p2');
    // Quem já tem dono não oferece.
    expect(tabela().queryByRole('combobox', { name: /Declarar dono de: Agora 1/ })).toBeNull();
  });
});

describe('cabeçalho por pessoa — vagas do Agora', () => {
  it('"Agora ▪▫▫ 1 de 3" e, com três, "cheio"', () => {
    const parcial = linhasDe([
      tarefa({ id: 'a', dono_id: 'p1', fila: 'agora' }),
      tarefa({ id: 'b', dono_id: 'p2', fila: 'agora' }),
      tarefa({ id: 'c', dono_id: 'p2', fila: 'agora' }),
      tarefa({ id: 'd', dono_id: 'p2', fila: 'agora' }),
    ]);
    render(<Tabela agrupada rows={parcial} />);
    const joao = faixa(tabela().getByRole('button', { name: /João Fernando/ }));
    const hugo = faixa(tabela().getByRole('button', { name: /Hugo Braga/ }));
    expect(within(joao).getByLabelText('Agora: 1 de 3 vagas ocupadas').textContent).toContain('▪▫▫');
    expect(within(joao).getByLabelText('Agora: 1 de 3 vagas ocupadas').textContent).toContain('1 de 3');
    expect(within(hugo).getByLabelText('Agora cheio: 3 de 3').textContent).toContain('cheio');
  });

  it('o grupo "Sem dono" não tem vaga, e a declaração de dono mora na célula da tarefa', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Órfã', dono_id: null })]);
    render(<Tabela agrupada rows={rows} />);
    const grupo = faixa(tabela().getByRole('button', { name: /Sem dono/ }));
    expect(within(grupo).queryByLabelText(/Agora/)).toBeNull();
    expect(tabela().getByRole('combobox', { name: 'Declarar dono de: Órfã' })).toBeTruthy();
  });
});

describe('linha da tarefa', () => {
  it('o botão de concluir mostra o estado pela forma: atrasada vence andamento', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Em curso', dono_id: 'p1', status: 'Em andamento', prazo: '2026-12-31' }),
      tarefa({ id: 'b', tarefa: 'Vencida', dono_id: 'p1', status: 'Em andamento', prazo: '2026-11-01' }),
      tarefa({ id: 'c', tarefa: 'Feita', dono_id: 'p1', status: 'Concluída' }),
    ]);
    render(<Tabela rows={rows} />);
    const estado = (nome: RegExp) => tabela().getByRole('button', { name: nome }).getAttribute('data-estado');
    expect(estado(/Concluir tarefa: Em curso/)).toBe('em_andamento');
    expect(estado(/Concluir tarefa: Vencida/)).toBe('atrasada');
    expect(estado(/Reabrir tarefa: Feita/)).toBe('concluida');
  });

  it('tipo em sobrelinha e uma linha de detalhes sob o título', () => {
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Plano', tipo: 'Melhoria de processo', detalhes: 'Revisar a régua do CD10' })]);
    render(<Tabela rows={rows} />);
    expect(tabela().getByText('Melhoria de processo').className).toBe('tarefa-sobrelinha');
    expect(tabela().getByText('Revisar a régua do CD10').className).toBe('tarefa-detalhe');
  });

  it('o título é o botão de editar, e a linha deixou de ser um botão', () => {
    const onOpenEdit = vi.fn();
    render(<Tabela onOpenEdit={onOpenEdit} />);
    fireEvent.click(tabela().getByRole('button', { name: 'Editar tarefa: Plano de excessos' }));
    expect(onOpenEdit).toHaveBeenCalledWith(0);
    expect(onOpenEdit).toHaveBeenCalledTimes(1);
    expect(tabela().getAllByRole('row').some(r => r.getAttribute('role') === 'button')).toBe(false);
  });
});

describe('definir prazo na linha', () => {
  it('só a aberta sem prazo oferece; a encerrada e a que já tem prazo não', () => {
    const rows = linhasDe([
      tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' }),
      tarefa({ id: 'b', tarefa: 'Com data', dono_id: 'p1', prazo: '2026-12-31' }),
      tarefa({ id: 'c', tarefa: 'Encerrada', dono_id: 'p1', status: 'Concluída' }),
    ]);
    render(<Tabela rows={rows} />);
    expect(tabela().getByRole('button', { name: 'Definir prazo de: Sem data' })).toBeTruthy();
    expect(tabela().queryByRole('button', { name: 'Definir prazo de: Com data' })).toBeNull();
    expect(tabela().queryByRole('button', { name: 'Definir prazo de: Encerrada' })).toBeNull();
  });

  it('abre na célula e o atalho grava a data sem abrir o modal', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 10)); // quarta
    try {
      const onPrazo = vi.fn().mockResolvedValue(true);
      const onOpenEdit = vi.fn();
      const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' })]);
      render(<Tabela rows={rows} onPrazo={onPrazo} onOpenEdit={onOpenEdit} />);
      fireEvent.click(tabela().getByRole('button', { name: 'Definir prazo de: Sem data' }));
      const grupo = tabela().getByRole('group', { name: 'Prazo de: Sem data' });
      expect(within(grupo).getByLabelText('Prazo de Sem data')).toBeTruthy();
      fireEvent.click(within(grupo).getByRole('button', { name: 'Sexta' }));
      expect(onPrazo).toHaveBeenCalledWith(0, '2026-12-18');
      expect(onOpenEdit).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('recusado, o campo continua aberto para tentar de novo', async () => {
    const onPrazo = vi.fn().mockResolvedValue(false);
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' })]);
    render(<Tabela rows={rows} onPrazo={onPrazo} />);
    fireEvent.click(tabela().getByRole('button', { name: 'Definir prazo de: Sem data' }));
    fireEvent.click(within(tabela().getByRole('group', { name: 'Prazo de: Sem data' })).getByRole('button', { name: 'Hoje' }));
    await waitFor(() => expect(onPrazo).toHaveBeenCalled());
    await waitFor(() => expect((tabela().getByLabelText('Prazo de Sem data') as HTMLInputElement).disabled).toBe(false));
    expect(tabela().getByRole('group', { name: 'Prazo de: Sem data' })).toBeTruthy();
  });

  it('digitar a data só grava com o ano inteiro', () => {
    const onPrazo = vi.fn().mockResolvedValue(true);
    const rows = linhasDe([tarefa({ id: 'a', tarefa: 'Sem data', dono_id: 'p1' })]);
    render(<Tabela rows={rows} onPrazo={onPrazo} />);
    fireEvent.click(tabela().getByRole('button', { name: 'Definir prazo de: Sem data' }));
    const campo = tabela().getByLabelText('Prazo de Sem data');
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
    render(<Tabela rows={rows()} busca="lead" />);
    const marcas = tabela().getAllByText('lead', { selector: 'mark' });
    expect(marcas).toHaveLength(1);
    expect(marcas[0].closest('.tarefa-trecho')?.textContent).toContain('Observações:');
    expect(tabela().queryByText('Primeira linha')).toBeNull();
  });

  it('termo no título: fica o detalhe de sempre', () => {
    render(<Tabela rows={rows()} busca="lead" />);
    expect(tabela().getByText('Outra coisa')).toBeTruthy();
  });
});
