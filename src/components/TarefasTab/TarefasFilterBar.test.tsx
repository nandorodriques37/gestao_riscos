// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TarefasFilterBar } from './TarefasFilterBar';

afterEach(cleanup);

const nada = () => {};

function Barra(p: { tipoFilter?: string; onExportarCsv?: () => void }) {
  return (
    <TarefasFilterBar
      search="" onSearchChange={nada}
      situacao="abertas" onSituacaoChange={nada} recorteKpi={null}
      tipoFilter={p.tipoFilter ?? 'Todos'} onTipoFilterChange={nada} tipoOptions={['Apps']}
      view="lista" onViewChange={nada} groupBy="fila" onGroupByChange={nada}
      visibleCount={3} totalCount={5}
      vinculoFilter="todas" onVinculoFilterChange={nada} vinculadasCount={2}
      density="comfortable" onDensityChange={nada}
      pessoaOptions={[]} pessoaFilter={[]} onPessoaFilterChange={nada} autorId={null}
      listGroupBy="fila" onListGroupByChange={nada}
      grupos={null} gruposFechados={[]} onGruposFechadosChange={nada}
      onExportarCsv={p.onExportarCsv ?? nada}
    />
  );
}

describe('barra de filtros — "Mais"', () => {
  it('origem, tipo e CSV ficam atrás de "Mais", que abre e fecha', () => {
    const exportar = vi.fn();
    render(<Barra onExportarCsv={exportar} />);
    expect(screen.queryByRole('combobox', { name: 'Tipo de tarefa' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Exportar CSV/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Mais/ }));
    expect(screen.getByRole('combobox', { name: 'Tipo de tarefa' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Origem do trabalho' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Exportar CSV/ }));
    expect(exportar).toHaveBeenCalledTimes(1);
  });

  it('com recorte escondido, "Mais" mostra o selo e já abre', () => {
    render(<Barra tipoFilter="Apps" />);
    expect(screen.getByLabelText('1 recortes em Mais')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Mais/ }).getAttribute('aria-expanded')).toBe('true');
  });
});
