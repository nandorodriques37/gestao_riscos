// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa, StoredTask, Task } from '../../types';
import { buildTaskRows } from '../../lib/taskRows';
import { CheckinPrazoModal } from './CheckinPrazoModal';

// Quarta-feira.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function tarefa(p: Partial<StoredTask>): StoredTask {
  return {
    id: 't', tipo: '', tarefa: 'Tarefa', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: 'p1', risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [], quem_aguarda: '', origem: '',
    ...p,
  };
}

const PESSOAS = [{ id: 'p1', nome: 'Ana', ativo: true }, { id: 'p2', nome: 'Beto', ativo: true }] as unknown as Pessoa[];
const TAREFAS = [
  tarefa({ id: 'a', tarefa: 'Alfa', prazo: '2026-12-10', tipo: 'Abastecimento', quem_aguarda: 'Lia', detalhes: 'Falta a resposta do centro' }),
  tarefa({ id: 'b', tarefa: 'Beta', obs: 'Só observação' }),
];
const LINHAS = buildTaskRows([...TAREFAS], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: '2026-12-16' });

function montar(gravar: (id: string, patch: Partial<Task>) => Promise<boolean> = () => Promise.resolve(true), quadro: StoredTask[] = TAREFAS) {
  const onGravar = vi.fn(gravar);
  const onTerminar = vi.fn();
  function Quadro() {
    // Como no app: o que grava aparece no quadro. Sobre o quadro dado, ele manda.
    const [tarefas, setTarefas] = useState(quadro);
    return (
      <CheckinPrazoModal
        pessoa="Ana" linhas={LINHAS} tarefas={tarefas} pessoas={[PESSOAS[1]]}
        onGravar={async (id, patch) => {
          const ok = await onGravar(id, patch);
          if (ok && quadro === TAREFAS) setTarefas(ts => ts.map(t => (t.id === id ? { ...t, ...patch } : t)));
          return ok;
        }}
        erroDoServidor={null} onTerminar={onTerminar} onClose={() => {}}
      />
    );
  }
  render(<Quadro />);
  return { onGravar, onTerminar };
}
const clicar = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('CheckinPrazoModal', () => {
  it('mostra o contexto da tarefa: frente, quem aguarda e o detalhe', () => {
    montar();
    const texto = screen.getByRole('dialog').textContent;
    expect(texto).toContain('Abastecimento');
    expect(texto).toContain('aguarda Lia');
    expect(screen.getByRole('group', { name: 'Contexto da tarefa' }).textContent).toBe('Falta a resposta do centro');
  });

  it('"Sexta" grava a próxima sexta, e a tarefa seguinte recebe o foco', async () => {
    const { onGravar } = montar();
    clicar(/^Sexta/);
    expect(onGravar).toHaveBeenCalledWith('a', { prazo: '2026-12-18' });
    await waitFor(() => expect(document.activeElement!.textContent).toBe('Beta'));
    // Sem detalhe, vale a observação.
    expect(screen.getByRole('group', { name: 'Contexto da tarefa' }).textContent).toBe('Só observação');
  });

  it('"Outra data" só vale de hoje em diante', () => {
    const { onGravar } = montar();
    clicar('Outra data');
    const campo = screen.getByLabelText('Outra data');
    fireEvent.change(campo, { target: { value: '2026-12-15' } });
    expect((screen.getByRole('button', { name: 'Definir' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: '2027-01-20' } });
    clicar('Definir');
    expect(onGravar).toHaveBeenCalledWith('a', { prazo: '2027-01-20' });
  });

  it('"Anterior" mostra o que ficou, e a nova escolha substitui a antiga num pedido só', async () => {
    const { onGravar } = montar();
    expect(screen.queryByRole('button', { name: '‹ Anterior' })).toBeNull();
    clicar('Concluir');
    await screen.findByText('Beta');
    clicar('‹ Anterior');
    expect(screen.getByRole('status').textContent).toBe('Ficou concluída. Outra escolha substitui esta.');
    clicar(/^\+1 semana/);
    // Volta a ficar aberta: senão a tarefa seguiria concluída, com prazo novo.
    expect(onGravar).toHaveBeenLastCalledWith('a', { status: 'A fazer', prazo: '2026-12-23' });
  });

  it('"Manter" ao voltar desfaz a decisão; "Próxima" segue sem mexer', async () => {
    const { onGravar, onTerminar } = montar();
    clicar(/^\+1 semana/);
    await screen.findByText('Beta');
    clicar('‹ Anterior');
    clicar('Próxima ›');
    expect(onGravar).toHaveBeenCalledTimes(1);
    clicar('‹ Anterior');
    clicar('Manter como está');
    expect(onGravar).toHaveBeenLastCalledWith('a', { prazo: '2026-12-10' });
    await screen.findByText('Beta');
    clicar('Manter como está');
    expect(await screen.findByText('2 mantidas.')).toBeTruthy();
    expect(onTerminar).toHaveBeenCalledTimes(1);
    expect(onGravar).toHaveBeenCalledTimes(2);
  });

  it('desfazer não apaga o prazo que outra pessoa gravou depois', async () => {
    // O quadro já traz a data de um colega, não a que o check-in gravou.
    const { onGravar } = montar(undefined, [{ ...TAREFAS[0], prazo: '2027-01-20' }, TAREFAS[1]]);
    clicar(/^\+1 semana/);
    await screen.findByText('Beta');
    clicar('‹ Anterior');
    clicar('Concluir');
    expect(onGravar).toHaveBeenLastCalledWith('a', { status: 'Concluída' });
  });

  it('com o Agora cheio, a reaberta volta em Próximo, e a tela diz', async () => {
    const cheio = ['x', 'y', 'z'].map(id => tarefa({ id, fila: 'agora' }));
    const { onGravar } = montar(undefined, [{ ...TAREFAS[0], fila: 'agora', status: 'Concluída' }, TAREFAS[1], ...cheio]);
    clicar('Concluir');
    await screen.findByText('Beta');
    clicar('‹ Anterior');
    clicar(/^\+1 semana/);
    expect(onGravar).toHaveBeenLastCalledWith('a', { status: 'A fazer', prazo: '2026-12-23', fila: 'proximo' });
    await screen.findByText('Beta');
    clicar('‹ Anterior');
    expect(screen.getByRole('status').textContent).toContain('em Próximo (o Agora está cheio)');
  });

  it('recusada, a tarefa da vez não anda', async () => {
    montar(() => Promise.resolve(false));
    fireEvent.change(screen.getByRole('combobox', { name: 'Passar para' }), { target: { value: 'p2' } });
    clicar('Passar');
    expect((await screen.findByRole('alert')).textContent).toContain('Não gravou');
    expect(screen.getByText('Alfa')).toBeTruthy();
  });
});
