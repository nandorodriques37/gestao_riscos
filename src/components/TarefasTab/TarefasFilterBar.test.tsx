// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GrupoLista } from './GrupoCabecalho';
import type { TaskView } from '../../lib/uiPrefs';
import { ContagemTarefas } from './ContagemTarefas';
import { TarefasFilterBar } from './TarefasFilterBar';

afterEach(cleanup);

const nada = () => {};

function Barra(p: { tipoFilter?: string; view?: TaskView; recorte?: { rotulo: string; limpar: () => void } }) {
  return (
    <TarefasFilterBar
      search="" onSearchChange={nada}
      situacao="abertas" onSituacaoChange={nada} recorteKpi={p.recorte ?? null}
      tipoFilter={p.tipoFilter ?? 'Todos'} onTipoFilterChange={nada} tipoOptions={['Apps']}
      view={p.view ?? 'lista'} groupBy="fila" onGroupByChange={nada}
      contagem={<span>3 de 5</span>}
      vinculoFilter="todas" onVinculoFilterChange={nada} vinculadasCount={2}
      density="comfortable" onDensityChange={nada}
      pessoaOptions={[]} pessoaFilter={[]} onPessoaFilterChange={nada} autorId={null}
      listGroupBy="fila" onListGroupByChange={nada}
    />
  );
}

describe('barra de filtros', () => {
  it('só filtra: nem troca de vista nem exportação moram nela', () => {
    render(<Barra />);
    expect(screen.queryByRole('group', { name: 'Modo de visualização' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Mais filtros/ }));
    expect(screen.queryByRole('button', { name: /CSV/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Observações/ })).toBeNull();
  });

  it('origem e tipo ficam atrás de "Mais filtros", que abre e fecha', () => {
    render(<Barra />);
    expect(screen.queryByRole('combobox', { name: 'Tipo de tarefa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Mais filtros/ }));
    expect(screen.getByRole('combobox', { name: 'Tipo de tarefa' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Origem do trabalho' })).toBeTruthy();
  });

  it('com recorte escondido, "Mais filtros" mostra o selo e já abre', () => {
    render(<Barra tipoFilter="Apps" />);
    expect(screen.getByLabelText('1 recorte em Mais filtros')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Mais filtros/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('o recorte de um indicador fica à vista, com o × que limpa', () => {
    const limpar = vi.fn();
    render(<Barra view="kanban" recorte={{ rotulo: 'Atrasadas', limpar }} />);
    expect(screen.getByText('3 de 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar o recorte Atrasadas' }));
    expect(limpar).toHaveBeenCalledTimes(1);
  });
});

describe('contagem da lista', () => {
  const grupos = [{ id: 'agora' }, { id: 'proximo' }] as unknown as GrupoLista[];

  it('diz quantas de quantas e recolhe ou abre todos os grupos', () => {
    const mudar = vi.fn();
    const { rerender } = render(<ContagemTarefas visiveis={50} total={233} grupos={grupos} fechados={[]} onFechados={mudar} />);
    expect(screen.getByText(/^50 de 233/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher todos' }));
    expect(mudar).toHaveBeenLastCalledWith(['agora', 'proximo']);
    rerender(<ContagemTarefas visiveis={50} total={233} grupos={grupos} fechados={['agora', 'proximo']} onFechados={mudar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir todos' }));
    expect(mudar).toHaveBeenLastCalledWith([]);
  });

  it('sem grupos, é só a contagem', () => {
    render(<ContagemTarefas visiveis={5} total={9} grupos={null} fechados={[]} onFechados={nada} />);
    expect(screen.getByText('5 de 9')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
