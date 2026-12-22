// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { AcaoRisco, Iniciativa, StoredRiskRecord } from '../../types';
import { GraficosTab } from './GraficosTab';

afterEach(cleanup);

function risco(id: string, r: Partial<StoredRiskRecord> = {}): StoredRiskRecord {
  return {
    id, version: 1, area: 'S&OP', rotina: '', categoria: '', risco: `Risco ${id}`, resposta: 'Mitigar',
    probab: null, impact: null, acoes: '', resultado: '', esforco: null, impacto2: null, gravidade: null,
    recurso: '', responsavel: '', status: '', obs: '', situacao: '', exposicao_rs: null, ...r,
  };
}
const acao = (id: string, risco_id: string, status: AcaoRisco['status']): AcaoRisco => ({
  id, risco_id, iniciativa_id: null, descricao: 'x', dono_id: null, prazo: null,
  indicador_sucesso: '', status, triagem: '', version: 1, updated_at: '',
});

// Dois tratados e não fechados, um em tratamento, um sem ação, e duas linhas
// sem descrição (uma com P × I crítico e ação concluída, outra vazia). O campo
// `status` legado diz o CONTRÁRIO do plano em todas: ninguém mais pode lê-lo.
const records = [
  risco('pronto1', { probab: 5, impact: 5, recurso: 'SUPPLY', status: 'Não iniciado', acoes: 'texto antigo' }),
  risco('pronto2', { probab: 4, impact: 4, recurso: 'SUPPLY', status: '', acoes: 'texto antigo' }),
  risco('andando', { probab: 2, impact: 4, recurso: 'DADOS', status: 'Concluído', acoes: 'texto antigo' }),
  risco('nu', { status: 'Concluído' }),
  risco('branco1', { risco: ' ', probab: 5, impact: 5, status: 'Concluído', acoes: 'texto antigo' }),
  risco('branco2', { risco: '' }),
];
const acoes = [
  acao('a1', 'pronto1', 'concluida'), acao('a2', 'pronto2', 'concluida'),
  acao('a3', 'andando', 'aberta'), acao('a4', 'branco1', 'concluida'),
];

function montar(rs = records, as = acoes) {
  render(
    <GraficosTab
      records={rs} acoes={as} iniciativas={[] as Iniciativa[]}
      cabecalho={(titulo, sub) => <header><h1>{titulo}</h1><p>{sub}</p></header>}
    />,
  );
}
const kpi = (rotulo: string) => screen.getAllByText(rotulo)
  .map(e => e.closest('.kpi-card')).find(Boolean) as HTMLElement;
const linhas = () => [...document.querySelectorAll('.desc-table tbody tr')].map(tr => (
  [...tr.querySelectorAll('td')].map(td => td.textContent)
));

it('conta só risco com descrição: a linha em branco não é avaliada nem crítica', () => {
  montar();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2 riscos críticos, 2 com probabilidade 4 ou 5');
  expect(screen.getByText('3 de 4 com nota · criticidade = probabilidade × impacto')).toBeTruthy();
  expect(kpi('Riscos avaliados').textContent).toContain('3');
  expect(kpi('Riscos avaliados').textContent).toContain('de 4');
  expect(kpi('Riscos críticos').textContent).toContain('2');
  expect(linhas()).toHaveLength(4);
  expect(screen.getByText(/^4 riscos no recorte/)).toBeTruthy();
});

it('empate na concentração escolhe a célula mais crítica', () => {
  montar([
    risco('a', { probab: 4, impact: 5 }), risco('b', { probab: 5, impact: 5 }), risco('c', { probab: 1, impact: 5 }),
  ], []);
  expect(screen.getByText(/^Maior concentração/).textContent).toBe('Maior concentração: P5 × I5 · 1 risco');
});

it('casa decimal sai com vírgula', () => {
  montar();
  // (25 + 16 + 8) / 3 = 16,33…
  expect(kpi('Score médio (P × I)').textContent).toContain('16,3');
});

it('"Ações concluídas" sai do plano de ação, não do status antigo do risco', () => {
  montar();
  expect(kpi('Ações concluídas').textContent).toContain('67%');
  expect(kpi('Ações concluídas').textContent).toContain('2 de 3 no plano de ação');
});

it('sem ação nenhuma, travessão em vez de 0%', () => {
  montar(records, []);
  expect(kpi('Ações concluídas').querySelector('.kpi-value')?.textContent).toBe('—');
  expect(kpi('Ações concluídas').textContent).toContain('nenhuma ação no plano');
});

it('os estados são os grupos da Fila, com o achado escrito', () => {
  montar();
  expect(screen.getByText('2 de 4 riscos estão prontos para fechar')).toBeTruthy();
  const grupo = screen.getByRole('group', { name: 'Estados do tratamento' });
  expect(within(grupo).getAllByRole('button').map(b => b.textContent)).toEqual([
    'Pronto para fechar2(50%)', 'Sem tratamento1(25%)', 'Em tratamento1(25%)', 'Mitigado0(0%)', 'Aceito0(0%)',
  ]);
});

it('a tabela mostra o estado do tratamento, e clicar num estado recorta a aba', () => {
  montar();
  expect(linhas().map(l => [l[0], l[3]])).toEqual([
    ['Risco pronto1', 'Pronto para fechar'], ['Risco pronto2', 'Pronto para fechar'],
    ['Risco andando', 'Em tratamento'], ['Risco nu', 'Sem tratamento'],
  ]);
  const grupo = screen.getByRole('group', { name: 'Estados do tratamento' });
  fireEvent.click(within(grupo).getByRole('button', { name: /Em tratamento/ }));
  expect(linhas().map(l => l[0])).toEqual(['Risco andando']);
  expect(screen.getByText('Tratamento: Em tratamento')).toBeTruthy();
  expect(screen.getByText(/^1 risco neste recorte/)).toBeTruthy();
});

it('recurso: a frase nomeia quem tem mais riscos; "sem recurso" é lacuna e vai para o fim', () => {
  montar([...records, risco('nu2'), risco('nu3')]);
  expect(screen.getByText('SUPPLY responde por 2 de 6 riscos')).toBeTruthy();
  const barras = [...document.querySelectorAll('.bar-row[data-recurso]')];
  expect(barras.map(b => b.getAttribute('aria-label'))).toEqual([
    'SUPPLY: 2 riscos (Pronto para fechar 2). Clique para filtrar.',
    'DADOS: 1 risco (Em tratamento 1). Clique para filtrar.',
    'Sem recurso definido: 3 riscos (Sem tratamento 3). Clique para filtrar.',
  ]);
});
