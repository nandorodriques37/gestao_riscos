import { describe, expect, it } from 'vitest';
import type { Pessoa, StoredTask } from '../types';
import { buildTaskRows } from './taskRows';
import {
  VAZIO, alternarValor, aplicarFiltros, linhasDaPlanilha, opcoesDoFiltro, ordenarPlanilha,
  patchDaCelula, planilhaParaCSV, proximaOrdem, valorDoFiltro,
} from './planilhaTarefas';

function tarefa(p: Partial<StoredTask>): StoredTask {
  return {
    id: 't', tipo: '', tarefa: 'Tarefa', detalhes: '',
    status: 'A fazer', responsavel: '', obs: '',
    prazo: null, fila: 'depois', dono_id: null, risco_id: null, iniciativa_id: null,
    triagem: '', indicador_sucesso: '', version: 1, anexos: [], quem_aguarda: '', origem: '',
    ...p,
  };
}

const PESSOAS = [{ id: 'p1', nome: 'Kauan', ativo: true }] as unknown as Pessoa[];
const HOJE = '2026-12-21';

const rows = buildTaskRows([
  tarefa({ id: 'a', tipo: 'Processos', tarefa: 'Zeta', prazo: '2026-12-30' }),
  tarefa({ id: 'b', tipo: 'Apps', tarefa: 'Beta', prazo: '2027-02-01', dono_id: 'p1' }),
  tarefa({ id: 'c', tipo: 'APPS', tarefa: 'Alfa', prazo: '2026-12-10', fila: 'agora', dono_id: 'p1' }),
  tarefa({ id: 'd', tipo: '', tarefa: 'Sem frente', quem_aguarda: 'Graziela' }),
  tarefa({ id: 'e', tipo: 'Processos', tarefa: 'Feita', status: 'Concluída' }),
], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: HOJE });

const ids = (rs: { task: { id: string } }[]) => rs.map(r => r.task.id);

describe('ordem da planilha', () => {
  it('sem escolha: frente (sem acento e sem caixa), depois prazo, sem frente no fim', () => {
    expect(ids(ordenarPlanilha(rows, null))).toEqual(['c', 'b', 'a', 'e', 'd']);
  });

  it('pela coluna, com o vazio no fim nos dois sentidos', () => {
    expect(ids(ordenarPlanilha(rows, { col: 'prazo', dir: 'asc' }))).toEqual(['c', 'a', 'b', 'e', 'd']);
    expect(ids(ordenarPlanilha(rows, { col: 'prazo', dir: 'desc' }))).toEqual(['b', 'a', 'c', 'e', 'd']);
  });

  it('fila na ordem Agora · Próximo · Depois, encerrada por último', () => {
    expect(ids(ordenarPlanilha(rows, { col: 'fila', dir: 'asc' }))[0]).toBe('c');
    expect(ids(ordenarPlanilha(rows, { col: 'fila', dir: 'asc' })).at(-1)).toBe('e');
  });

  it('o clique no cabeçalho cicla: crescente, decrescente, padrão', () => {
    const a = proximaOrdem(null, 'prazo');
    expect(a).toEqual({ col: 'prazo', dir: 'asc' });
    const d = proximaOrdem(a, 'prazo');
    expect(d).toEqual({ col: 'prazo', dir: 'desc' });
    expect(proximaOrdem(d, 'prazo')).toBeNull();
    expect(proximaOrdem(d, 'frente')).toEqual({ col: 'frente', dir: 'asc' });
  });
});

describe('filtro por coluna', () => {
  it('frente casa sem caixa e mostra a grafia da maioria; vazio vira "Sem frente"', () => {
    const op = opcoesDoFiltro(rows, 'frente');
    expect(op.map(o => [o.rotulo, o.n])).toEqual([['Apps', 2], ['Processos', 2], ['Sem frente', 1]]);
    expect(ids(aplicarFiltros(rows, { frente: [valorDoFiltro(rows[1], 'frente')] }))).toEqual(['b', 'c']);
  });

  it('prazo filtra por faixa: atrasada, vence em 7 dias, adiante, sem prazo', () => {
    const op = opcoesDoFiltro(rows, 'prazo').map(o => o.rotulo);
    expect(op).toEqual(['Atrasada', 'Mais adiante', 'Sem prazo', 'Encerrada']);
    expect(ids(aplicarFiltros(rows, { prazo: ['atrasada'] }))).toEqual(['c']);
  });

  it('encerrada tem faixa própria, mesmo com prazo vencido ou na semana', () => {
    const fechadas = buildTaskRows([
      tarefa({ id: 'x', prazo: '2026-12-01', status: 'Concluída' }),
      tarefa({ id: 'y', prazo: '2026-12-23', status: 'Cancelada' }),
    ], { riscos: [], iniciativas: [], pessoas: PESSOAS, hoje: HOJE });
    expect(fechadas.map(r => valorDoFiltro(r, 'prazo'))).toEqual(['encerrada', 'encerrada']);
    expect(ids(aplicarFiltros(rows, { prazo: ['adiante'] }))).toEqual(['a', 'b']);
  });

  it('responsável: sem dono é um valor próprio', () => {
    expect(ids(aplicarFiltros(rows, { responsavel: [VAZIO] }))).toEqual(['a', 'd', 'e']);
  });

  it('duas colunas filtram juntas (E), e lista vazia é "todas"', () => {
    expect(ids(aplicarFiltros(rows, { frente: [VAZIO], quem_aguarda: [] }))).toEqual(['d']);
    expect(ids(aplicarFiltros(rows, { status: ['A fazer'], responsavel: ['p1'] }))).toEqual(['b', 'c']);
  });

  it('marcar o último que faltava volta a "todos"', () => {
    expect(alternarValor(['a'], 'b', ['a', 'b'])).toEqual([]);
    expect(alternarValor(['a', 'b'], 'b', ['a', 'b', 'c'])).toEqual(['a']);
  });

  it('linhasDaPlanilha filtra e depois ordena', () => {
    expect(ids(linhasDaPlanilha(rows, { status: ['A fazer'] }, null))).toEqual(['c', 'b', 'a', 'd']);
  });
});

describe('edição na célula', () => {
  const [a] = rows;
  it('nada muda, nada grava', () => {
    expect(patchDaCelula(a, 'tarefa', 'Zeta')).toBeNull();
    expect(patchDaCelula(a, 'frente', 'Processos ')).toBeNull();
  });

  it('título vazio não grava; texto de uma linha é aparado', () => {
    expect(patchDaCelula(a, 'tarefa', '   ')).toBeNull();
    expect(patchDaCelula(a, 'tarefa', ' Zeta 2 ')).toEqual({ tarefa: 'Zeta 2' });
    expect(patchDaCelula(a, 'quem_aguarda', ' Graziela ')).toEqual({ quem_aguarda: 'Graziela' });
  });

  it('prazo: ano pela metade não grava; apagar grava nulo', () => {
    expect(patchDaCelula(a, 'prazo', '0002-12-30')).toBeNull();
    expect(patchDaCelula(a, 'prazo', '2027-01-05')).toEqual({ prazo: '2027-01-05' });
    expect(patchDaCelula(a, 'prazo', '')).toEqual({ prazo: null });
  });

  it('fila, status e dono vão como campo do PATCH', () => {
    expect(patchDaCelula(a, 'fila', 'proximo')).toEqual({ fila: 'proximo' });
    expect(patchDaCelula(a, 'status', 'Em andamento')).toEqual({ status: 'Em andamento' });
    expect(patchDaCelula(a, 'responsavel', 'p1')).toEqual({ dono_id: 'p1' });
  });
});

describe('CSV da planilha', () => {
  it('as onze colunas da tela, na ordem da tela', () => {
    const csv = planilhaParaCSV(linhasDaPlanilha(rows, {}, null)).split('\r\n');
    expect(csv[0]).toBe('"Frente";"Tarefa";"O que precisa ser feito";"Prazo";"Fila";"Status";"Responsável";"Quem aguarda";"Origem";"Observações";"Risco"');
    expect(csv[1].startsWith('"APPS";"Alfa";"";"2026-12-10";"Agora";"A fazer";"Kauan"')).toBe(true);
    // Encerrada sai da fila: célula vazia.
    expect(csv[4]).toContain('"Feita";"";"";"";"Concluída";""');
  });
});
