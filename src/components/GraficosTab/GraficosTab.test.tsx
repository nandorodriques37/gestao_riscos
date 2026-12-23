// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AcaoRisco, StoredRiskRecord } from '../../types';
import { FILTRO_VAZIO, type FiltroRiscos } from '../../lib/linhasDeRisco';
import { GraficosTab } from './GraficosTab';

const trouxeAVista = vi.fn();
beforeEach(() => {
  sessionStorage.clear();
  trouxeAVista.mockClear();
  // O jsdom não rola nada; aqui importa que o cartão pediu.
  Element.prototype.scrollIntoView = trouxeAVista;
});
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
  risco('andando', { area: 'CD', probab: 2, impact: 4, recurso: 'DADOS', status: 'Concluído', acoes: 'texto antigo' }),
  risco('nu', { status: 'Concluído' }),
  risco('branco1', { risco: ' ', probab: 5, impact: 5, status: 'Concluído', acoes: 'texto antigo' }),
  risco('branco2', { risco: '' }),
];
const acoes = [
  acao('a1', 'pronto1', 'concluida'), acao('a2', 'pronto2', 'concluida'),
  acao('a3', 'andando', 'aberta'), acao('a4', 'branco1', 'concluida'),
];

function montar(rs = records, as = acoes) {
  const onAbrirRisco = vi.fn();
  function Tela() {
    const [filtro, setFiltro] = useState<FiltroRiscos>(FILTRO_VAZIO);
    return (
      <GraficosTab
        records={rs} acoes={as} iniciativas={[]} objetivos={[]} pessoas={[]}
        filtro={filtro} onFiltro={setFiltro} onAbrirRisco={onAbrirRisco}
        cabecalho={(titulo, sub) => <header><h1>{titulo}</h1><p>{sub}</p></header>}
      />
    );
  }
  render(<Tela />);
  return { onAbrirRisco };
}
const fato = (rotulo: string) => screen.getByText(rotulo).parentElement!.querySelector('dd')!.textContent;
const barra = (nome: string) => screen.getByRole('button', { name: new RegExp(`^${nome}: `) });
/** O cartão dos nomes: o que ele diz e quem ele lista. */
const nomes = () => {
  const cartao = document.querySelector<HTMLElement>('.analise-nomes');
  return cartao && {
    titulo: within(cartao).getByRole('heading').textContent,
    lista: within(cartao).getAllByRole('listitem').map(li => li.textContent),
  };
};

it('conta só risco com descrição: a linha em branco não é avaliada nem crítica', () => {
  montar();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2 riscos críticos, 2 com probabilidade 4 ou 5');
  expect(screen.getByText('3 de 4 com nota · criticidade = probabilidade × impacto')).toBeTruthy();
  expect(screen.getByText('67% dos avaliados são críticos')).toBeTruthy();
  expect(fato('Sem nota, fora do mapa')).toBe('1 de 4');
});

it('empate na concentração escolhe a célula mais crítica', () => {
  montar([
    risco('a', { probab: 4, impact: 5 }), risco('b', { probab: 5, impact: 5 }), risco('c', { probab: 1, impact: 5 }),
  ], []);
  expect(screen.getByText(/^Maior concentração/).textContent).toBe('Maior concentração: P5 × I5 · 1 risco');
});

it('a nota média sai com vírgula; sem nota nenhuma, travessão', () => {
  montar();
  // (25 + 16 + 8) / 3 = 16,33…
  expect(fato('Nota média')).toBe('16,3');
  cleanup();
  montar([risco('nu')], []);
  expect(fato('Nota média')).toBe('—');
});

it('"Ações concluídas" sai do plano de ação, não do status antigo do risco; sem ação, travessão', () => {
  montar();
  expect(fato('Ações concluídas')).toBe('2 de 3');
  cleanup();
  montar(records, []);
  expect(fato('Ações concluídas')).toBe('—');
});

it('as barras contam riscos por faixa, com os sem nota, e a frase nomeia quem concentra', () => {
  montar();
  expect(screen.getByText('S&OP tem 3 dos 4 riscos, 2 críticos')).toBeTruthy();
  const recursos = within(screen.getByRole('group', { name: 'Recurso' })).getAllByRole('button');
  expect(recursos.map(b => b.getAttribute('aria-label'))).toEqual([
    'SUPPLY: 2 riscos (Crítico 2). Clique para ver os nomes.',
    'DADOS: 1 risco (Médio 1). Clique para ver os nomes.',
    'Sem recurso definido: 1 risco (Sem nota 1). Clique para ver os nomes.',
  ]);
  // A legenda diz o que é a hachura: falta, não uma quinta faixa.
  expect([...document.querySelectorAll('.color-legend-item')].map(i => i.textContent)).toEqual(['Crítico', 'Alto', 'Médio', 'Baixo', 'Sem nota']);
});

it('clicar numa barra mostra os nomes, à vista, e cada um abre o risco; clicar de novo fecha', () => {
  const { onAbrirRisco } = montar();
  expect(nomes()).toBeNull();
  fireEvent.click(barra('S&OP'));
  expect(nomes()).toEqual({
    titulo: 'Área S&OP · 3 riscos',
    lista: ['Risco pronto1Crítico25ação concluída', 'Risco pronto2Crítico16ação concluída', 'Risco nusem notanenhuma ação'],
  });
  // A barra pode estar uma tela abaixo do cartão.
  expect(trouxeAVista).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: /^Risco pronto2/ }));
  expect(onAbrirRisco).toHaveBeenCalledWith('pronto2');
  expect(barra('S&OP').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(barra('S&OP'));
  expect(nomes()).toBeNull();
});

it('a barra do campo em branco também mostra os nomes', () => {
  montar();
  fireEvent.click(barra('Sem recurso definido'));
  expect(nomes()).toEqual({ titulo: 'Sem recurso definido · 1 risco', lista: ['Risco nusem notanenhuma ação'] });
});

it('célula do mapa e faixa da rosca fazem o mesmo; "Limpar" desfaz', () => {
  montar();
  fireEvent.click(screen.getByRole('button', { name: /^Probabilidade 2 · Impacto 4/ }));
  expect(nomes()?.titulo).toBe('Probabilidade 2 × Impacto 4 · 1 risco');
  fireEvent.click(screen.getByRole('button', { name: 'Limpar ×' }));
  fireEvent.click(screen.getByRole('button', { name: /^Crítico2/ }));
  expect(nomes()?.titulo).toBe('Criticidade Crítico · 2 riscos');
  expect(screen.getByRole('button', { name: /^Crítico2/ }).getAttribute('aria-pressed')).toBe('true');
});

it('mais de oito nomes: os oito mais críticos e "ver todos"', () => {
  montar(Array.from({ length: 11 }, (_, i) => risco(`${i}`, { probab: 5, impact: (i % 5) + 1 })), []);
  fireEvent.click(barra('S&OP'));
  expect(nomes()?.lista).toHaveLength(8);
  fireEvent.click(screen.getByRole('button', { name: 'ver todos' }));
  expect(nomes()?.lista).toHaveLength(11);
});

it('o filtro da aba recorta todos os gráficos, e mudá-lo solta o que estava clicado', () => {
  montar();
  fireEvent.click(barra('S&OP'));
  fireEvent.click(screen.getByRole('button', { name: /^Em tratamento/ }));
  expect(nomes()).toBeNull();
  expect(screen.getByText('Maior concentração: P2 × I4 · 1 risco')).toBeTruthy();
  // O título fala do registro inteiro: filtrar não troca a frase da página.
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2 riscos críticos, 2 com probabilidade 4 ou 5');
  fireEvent.change(screen.getByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'zebra' } });
  fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
  expect(barra('S&OP')).toBeTruthy();
});

it('sem risco mapeado, diz por que não há gráfico', () => {
  montar([risco('branco', { risco: '' })], []);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Análise de riscos');
  expect(screen.getByText('Nenhum risco mapeado')).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Estado do risco' })).toBeNull();
});
