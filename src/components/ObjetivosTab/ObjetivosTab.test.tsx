// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ObjetivosTab } from './ObjetivosTab';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import type { AcaoRisco, Iniciativa, Kr, Medicao, Objetivo, StoredRiskRecord } from '../../types';
import { OBJETIVO_BALDE } from '../../lib/portfolioUi';

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

// Ordem manual do servidor: o abandonado `x` e o balde ficam no meio de
// propósito — reordenar os visíveis não pode tirá-los do lugar.
const objetivos = [
  { id: 'a', descricao: 'Disponibilidade', status: 'ativo', indicador: 'Ruptura', unidade: '%', baseline: 8, meta: 4, prazo: '2027-01-01', dono_id: 'p' },
  { id: 'x', descricao: 'Antigo', status: 'abandonado', indicador: '', unidade: '', baseline: null, meta: null, prazo: null, dono_id: null },
  { id: 'b', descricao: 'Margem', status: 'ativo', indicador: '', unidade: '', baseline: null, meta: null, prazo: null, dono_id: null },
  { id: 'balde', descricao: OBJETIVO_BALDE, status: 'ativo', indicador: '', unidade: '', baseline: null, meta: null, prazo: '2020-01-01', dono_id: null },
  { id: 'c', descricao: 'Capital de giro', status: 'ativo', indicador: '', unidade: '', baseline: null, meta: null, prazo: '2026-10-01', dono_id: null },
] as Objetivo[];

const iniciativas = [
  { id: 'i1', objetivo_id: 'a', nome: 'BI de rupturas', status: 'concluida', impacto_rs: 100_000 },
  { id: 'i2', objetivo_id: 'a', nome: 'Rever pedidos', status: 'em_execucao', impacto_rs: 50_000 },
  { id: 'i3', objetivo_id: 'b', nome: 'Renegociar fretes', status: 'concluida', impacto_rs: 900_000 },
  { id: 'i4', objetivo_id: 'c', nome: 'Prazo de fornecedor', status: 'em_execucao', impacto_rs: null },
  { id: 'i5', objetivo_id: 'balde', nome: 'Migrada', status: 'backlog', impacto_rs: null },
] as Iniciativa[];

// r1 mitigado confirmado; r2 em tratamento; r3 com o tratamento ENTREGUE
// (ação e iniciativa concluídas) mas não fechado — não conta como neutralizado.
const acoes = [
  { id: 'ac1', risco_id: 'r1', iniciativa_id: 'i1', status: 'concluida' },
  { id: 'ac2', risco_id: 'r2', iniciativa_id: 'i2', status: 'em_andamento' },
  { id: 'ac3', risco_id: 'r3', iniciativa_id: 'i3', status: 'concluida' },
] as AcaoRisco[];

const riscos = [
  { id: 'r1', risco: 'Falta de estoque', probab: 3, impact: 4, resposta: 'Mitigar', situacao: 'mitigado' },
  { id: 'r2', risco: 'Atraso de pedido', probab: 2, impact: 3, resposta: 'Mitigar', situacao: 'validado' },
  { id: 'r3', risco: 'Frete caro', probab: 4, impact: 4, resposta: 'Mitigar', situacao: 'validado' },
] as unknown as StoredRiskRecord[];

interface Opcoes {
  idsDoRecorte?: Set<string>;
  objetivoPedido?: string;
  objetivos?: Objetivo[];
  iniciativas?: Iniciativa[];
  krs?: Kr[];
  medicoes?: Medicao[];
  reordenarObjetivos?: (ordem: string[]) => Promise<boolean>;
}

function montar(opcoes: Opcoes = {}) {
  const reordenarObjetivos = vi.fn(opcoes.reordenarObjetivos ?? (async () => true));
  const onIrPara = vi.fn();
  const pf = {
    portfolio: {
      objetivos: opcoes.objetivos ?? objetivos, iniciativas: opcoes.iniciativas ?? iniciativas, acoes_risco: acoes,
      krs: opcoes.krs ?? [], medicoes: opcoes.medicoes ?? [], marcos: [],
      pessoas: [{ id: 'p', nome: 'Ana' }],
    },
    loading: false, saving: false, error: null, clearError: vi.fn(),
    createEntidade: vi.fn(), patchEntidade: vi.fn(), deleteEntidade: vi.fn(),
    reordenarObjetivos,
  } as unknown as UsePortfolio;
  const tela = (ids?: Set<string>) => (
    <ObjetivosTab
      riscos={riscos} pf={pf} idsDoRecorte={ids} objetivoPedido={opcoes.objetivoPedido}
      onIrPara={onIrPara} onAbrirIniciativa={vi.fn()} onAbrirRisco={vi.fn()} onCriarIniciativa={vi.fn()}
    />
  );
  const { rerender } = render(tela(opcoes.idsDoRecorte));
  return { reordenarObjetivos, onIrPara, trocarRecorte: (ids?: Set<string>) => rerender(tela(ids)) };
}

/** Gravação que só termina quando o teste manda — para pôr duas em voo. */
function gravacoesAdiadas() {
  const pendentes: ((ok: boolean) => void)[] = [];
  const gravar = (_ordem: string[]) => new Promise<boolean>(resolve => { pendentes.push(resolve); });
  return { gravar, terminar: async (i: number, ok: boolean) => { await act(async () => { pendentes[i](ok); }); } };
}

/** Nomes das linhas, na ordem da tela. */
function ordemNaTela(): string[] {
  return screen.getAllByRole('button', { name: /^Detalhe de / })
    .map(b => (b.getAttribute('aria-label') ?? '').replace('Detalhe de ', ''));
}

const alca = (nome: string) => screen.getByRole('button', { name: `Reordenar ${nome}. Setas movem.` });
const ordenarPor = (criterio: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Ordem' }), { target: { value: criterio } });
/** A linha de um objetivo, pelo nome. */
const linha = (nome: string) => screen.getByRole('button', { name: `Detalhe de ${nome}` }).closest('li') as HTMLElement;
/** Os objetivos abertos, na ordem da tela. */
const abertos = () => screen.queryAllByRole('button', { name: /^Detalhe de /, expanded: true })
  .map(b => (b.getAttribute('aria-label') ?? '').replace('Detalhe de ', ''));
const celula = (nome: string, area: string) => linha(nome).querySelector<HTMLElement>(`[data-area="${area}"]`);

it('abre recolhido e o chevron expande o detalhe', () => {
  montar();
  const chevron = screen.getByRole('button', { name: 'Detalhe de Disponibilidade' });
  expect(chevron.getAttribute('aria-expanded')).toBe('false');
  expect(document.getElementById('objetivo-detalhe-a')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Detalhe de Disponibilidade' })).toBeNull();

  fireEvent.click(chevron);
  expect(chevron.getAttribute('aria-expanded')).toBe('true');
  const detalhe = screen.getByRole('region', { name: 'Detalhe de Disponibilidade' });
  expect(chevron.getAttribute('aria-controls')).toBe(detalhe.id);
  expect(within(detalhe).getByRole('heading', { name: 'O número andou?' })).toBeTruthy();
  expect(within(detalhe).getByRole('heading', { name: 'Quanto as entregas renderam?' })).toBeTruthy();
  expect(within(detalhe).getByRole('heading', { name: 'O que ainda ameaça?' })).toBeTruthy();
});

it('"Expandir tudo" abre todos os visíveis e vira "Recolher tudo"', () => {
  montar();
  fireEvent.click(screen.getByRole('button', { name: 'Expandir tudo' }));
  const chevrons = screen.getAllByRole('button', { name: /^Detalhe de / });
  expect(chevrons).toHaveLength(4);
  for (const c of chevrons) expect(c.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Recolher tudo' }));
  for (const c of chevrons) expect(c.getAttribute('aria-expanded')).toBe('false');
});

it('trocar o critério para Impacto reordena a vista e desabilita a alça', () => {
  const { reordenarObjetivos } = montar();
  expect(ordemNaTela()).toEqual(['Disponibilidade', 'Margem', 'Capital de giro', OBJETIVO_BALDE]);
  expect((alca('Disponibilidade') as HTMLButtonElement).disabled).toBe(false);

  ordenarPor('impacto');
  // Entregue + em jogo: Margem 900 mil, Disponibilidade 150 mil, Capital 0.
  expect(ordemNaTela()).toEqual(['Margem', 'Disponibilidade', 'Capital de giro', OBJETIVO_BALDE]);
  expect((alca('Margem') as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Reordenar' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText('Vista por impacto. A ordem manual continua guardada.')).toBeTruthy();

  // A vista não grava nada: seta na alça desabilitada não reordena.
  fireEvent.keyDown(alca('Margem'), { key: 'ArrowDown' });
  expect(reordenarObjetivos).not.toHaveBeenCalled();
});

it('ArrowDown na alça grava a ordem completa, com os ocultos no lugar', async () => {
  const { reordenarObjetivos } = montar();
  fireEvent.keyDown(alca('Disponibilidade'), { key: 'ArrowDown' });

  // Visíveis [a, b, c] → [b, a, c]; o abandonado `x` e o balde não se movem.
  expect(reordenarObjetivos).toHaveBeenCalledTimes(1);
  expect(reordenarObjetivos).toHaveBeenCalledWith(['b', 'x', 'a', 'balde', 'c']);
  // A tela já mostra a ordem pendente enquanto grava.
  expect(ordemNaTela()).toEqual(['Margem', 'Disponibilidade', 'Capital de giro', OBJETIVO_BALDE]);
  expect(screen.getByText('Disponibilidade na posição 2 de 3')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Ordem salva · vale para todos')).toBeTruthy());
});

it('o balde fica sempre por último e sem alça, em qualquer critério', () => {
  montar();
  expect(screen.queryByRole('button', { name: `Reordenar ${OBJETIVO_BALDE}. Setas movem.` })).toBeNull();
  expect(ordemNaTela().at(-1)).toBe(OBJETIVO_BALDE);

  // Por prazo o balde (2020) viria primeiro; continua no fim.
  ordenarPor('prazo');
  expect(ordemNaTela()).toEqual(['Capital de giro', 'Disponibilidade', 'Margem', OBJETIVO_BALDE]);
  const itens = within(screen.getByRole('region', { name: 'Objetivos' })).getAllByRole('listitem');
  expect(itens.at(-1)?.getAttribute('data-balde')).toBe('true');
});

it('a faixa do plano conta objetivos, iniciativas e riscos, cada um com o que falta', () => {
  const { onIrPara } = montar();
  const numeros = [...document.querySelectorAll('.plano-numeros > div')].map(el => [
    el.querySelector('.plano-numero')?.textContent, el.querySelector('dt')?.textContent, el.querySelector('dd:last-child')?.textContent,
  ]);
  expect(numeros).toEqual([
    // O balde da migração é ativo no banco, mas não é direção: fica fora.
    ['3', 'objetivos', '3 sem KR'],
    ['3', 'iniciativas abertas', '3 não movem KR'],
    // r3 teve o tratamento entregue, mas ninguém confirmou o mitigado.
    ['3', 'riscos', '1 neutralizado'],
  ]);

  // O botão leva exatamente às que o número conta.
  fireEvent.click(screen.getByRole('button', { name: '3 não movem KR' }));
  expect(onIrPara).toHaveBeenCalledWith('iniciativas', 'iniciativa_sem_kr');
  fireEvent.click(screen.getByRole('button', { name: '3 sem KR' }));
  expect(screen.getByRole('region', { name: 'Revisão do plano' })).toBeTruthy();
});

it('a faixa não muda de base com o recorte: ela é do plano inteiro, a lista é que filtra', () => {
  montar({ idsDoRecorte: new Set(['c']) });
  expect(ordemNaTela()).toEqual(['Capital de giro']);
  const cifras = [...document.querySelectorAll('.plano-numero')].map(el => el.textContent);
  expect(cifras).toEqual(['3', '3', '3']);
});

it('em repouso a lista não explica a ordem; a ajuda aparece no modo Reordenar', () => {
  montar();
  const estado = document.querySelector('.objetivos-estado') as HTMLElement;
  expect(estado.textContent).toBe('');

  fireEvent.click(screen.getByRole('button', { name: 'Reordenar' }));
  expect(estado.textContent).toBe('Use ↑ ↓ em cada linha. A ordem vale para todos.');
  fireEvent.click(screen.getByRole('button', { name: 'Pronto' }));
  expect(estado.textContent).toBe('');
  expect(screen.getByRole('button', { name: 'Reordenar' })).toBeTruthy();
});

it('a linha de cada objetivo diz se alguém trabalha nele', () => {
  montar({ iniciativas: iniciativas.filter(i => i.id !== 'i4') });
  expect(linha('Disponibilidade').querySelector('.objetivo-meta')?.textContent).toContain('1 iniciativa ativa');
  expect(linha('Capital de giro').querySelector('.objetivo-meta')?.textContent).toContain('sem iniciativa ativa');
});

it('chegar com recorte mostra e abre só os objetivos recortados', () => {
  montar({ idsDoRecorte: new Set(['c']) });
  expect(ordemNaTela()).toEqual(['Capital de giro']);
  expect(screen.getByRole('button', { name: 'Detalhe de Capital de giro' }).getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('region', { name: 'Detalhe de Capital de giro' })).toBeTruthy();
});

it('movimentos seguidos gravam um por vez, e só a ordem mais recente sai depois', async () => {
  const { gravar, terminar } = gravacoesAdiadas();
  const { reordenarObjetivos } = montar({ reordenarObjetivos: gravar });

  fireEvent.keyDown(alca('Disponibilidade'), { key: 'ArrowDown' }); // [b, a, c]
  fireEvent.keyDown(alca('Disponibilidade'), { key: 'ArrowDown' }); // [b, c, a]
  fireEvent.keyDown(alca('Capital de giro'), { key: 'ArrowUp' });   // [c, b, a]

  // Um POST em voo; a tela já mostra a última ordem, que espera a vez.
  expect(reordenarObjetivos).toHaveBeenCalledTimes(1);
  expect(reordenarObjetivos).toHaveBeenLastCalledWith(['b', 'x', 'a', 'balde', 'c']);
  expect(ordemNaTela()).toEqual(['Capital de giro', 'Margem', 'Disponibilidade', OBJETIVO_BALDE]);

  // O primeiro termina: sai só a mais recente — a do meio já foi superada.
  await terminar(0, true);
  expect(reordenarObjetivos).toHaveBeenCalledTimes(2);
  expect(reordenarObjetivos).toHaveBeenLastCalledWith(['c', 'x', 'b', 'balde', 'a']);
  expect(screen.getByText('Salvando a ordem…')).toBeTruthy();
  expect(screen.queryByText('Ordem salva · vale para todos')).toBeNull();

  await terminar(1, true);
  expect(reordenarObjetivos).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Ordem salva · vale para todos')).toBeTruthy();
});

it('falha na gravação derruba a fila e volta à ordem do servidor', async () => {
  const { gravar, terminar } = gravacoesAdiadas();
  const { reordenarObjetivos } = montar({ reordenarObjetivos: gravar });

  fireEvent.keyDown(alca('Disponibilidade'), { key: 'ArrowDown' });
  fireEvent.keyDown(alca('Disponibilidade'), { key: 'ArrowDown' });
  await terminar(0, false);

  // A segunda foi montada sobre a que o servidor recusou: não viaja.
  expect(reordenarObjetivos).toHaveBeenCalledTimes(1);
  expect(ordemNaTela()).toEqual(['Disponibilidade', 'Margem', 'Capital de giro', OBJETIVO_BALDE]);
  expect(screen.getByText('A ordem não foi salva. A lista voltou à ordem anterior.')).toBeTruthy();
});

it('foco levado para fora da lista não é puxado de volta para a alça', async () => {
  const { gravar, terminar } = gravacoesAdiadas();
  montar({ reordenarObjetivos: gravar });

  const a = alca('Disponibilidade');
  a.focus();
  fireEvent.keyDown(a, { key: 'ArrowDown' });
  // A pessoa sai da lista pelo teclado e cai num botão que fica desabilitado
  // — como o "Salvando…" de um modal — enquanto a lista ainda re-renderiza.
  const fora = screen.getByRole('button', { name: '+ Novo objetivo' }) as HTMLButtonElement;
  fora.focus();
  fora.disabled = true;
  await terminar(0, true);

  expect(document.activeElement).toBe(fora);
});

it('link para um objetivo: abre o dele na Árvore e, se fechado depois, ele não reabre sozinho', () => {
  sessionStorage.setItem('riskMatrix.session.plano.vista', JSON.stringify('revisao'));
  const { trocarRecorte } = montar({ objetivoPedido: 'b' });
  expect(abertos()).toEqual(['Margem']);
  fireEvent.click(screen.getByRole('button', { name: 'Detalhe de Margem' }));
  // A leitura de 15 em 15 s monta a tela de novo com o mesmo endereço.
  trocarRecorte();
  expect(abertos()).toEqual([]);
});

it('link para um objetivo abandonado: ele aparece, em vez de a lista abrir sem ele', () => {
  montar({ objetivoPedido: 'x' });
  expect(abertos()).toEqual(['Antigo']);
});

it('link para um objetivo que não existe mais: o Plano abre como sempre', () => {
  montar({ objetivoPedido: 'apagado' });
  expect(ordemNaTela()).toHaveLength(4);
  expect(abertos()).toEqual([]);
});

it('recorte que encolhe não reabre o objetivo que a pessoa fechou', () => {
  const { trocarRecorte } = montar({ idsDoRecorte: new Set(['a', 'c']) });
  const chevronA = () => screen.getByRole('button', { name: 'Detalhe de Disponibilidade' });
  expect(chevronA().getAttribute('aria-expanded')).toBe('true');

  fireEvent.click(chevronA());
  expect(chevronA().getAttribute('aria-expanded')).toBe('false');

  // A lacuna de `c` foi resolvida: o recorte agora é só `a`.
  trocarRecorte(new Set(['a']));
  expect(chevronA().getAttribute('aria-expanded')).toBe('false');
});

it('sem nenhum valor declarado, impacto não ocupa coluna, total nem cartão; volta com o primeiro', () => {
  montar({ iniciativas: iniciativas.map(i => ({ ...i, impacto_rs: null })) });
  expect(document.querySelector('[data-area="imp"]')).toBeNull();
  expect(document.querySelector('.objetivos-total')).toBeNull();
  expect(screen.queryByRole('region', { name: 'De onde vem o impacto' })).toBeNull();
  // O que falta continua dito, uma vez, no pé da lista.
  const faltam = screen.getByRole('complementary', { name: 'Faltam dados' });
  expect(within(faltam).getByRole('button', { name: /Valor de impacto das iniciativas\s*0\/4/ })).toBeTruthy();

  cleanup();
  montar();
  expect(celula('Margem', 'imp')?.textContent).toContain('R$ 900 mil');
  expect(document.querySelector('.objetivos-total')).toBeTruthy();
  expect(screen.getByRole('region', { name: 'De onde vem o impacto' })).toBeTruthy();
});

it('"Faltam dados" fica no pé da lista e cada campo leva a quem preenche', () => {
  const { onIrPara } = montar();
  const faltam = screen.getByRole('complementary', { name: 'Faltam dados' });
  const lista = screen.getByRole('region', { name: 'Objetivos' });
  expect(lista.compareDocumentPosition(faltam) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(within(faltam).getByRole('button', { name: /Valor de impacto das iniciativas/ }));
  expect(onIrPara).toHaveBeenCalledWith('iniciativas');
  fireEvent.click(within(faltam).getByRole('button', { name: /Objetivos com KR medido\s*0\/3/ }));
  expect(screen.getByRole('region', { name: 'Revisão do plano' })).toBeTruthy();
});

it('Tendência só ganha coluna quando algum KR tem duas leituras', () => {
  const krs = [{ id: 'k1', objetivo_id: 'a', titulo: 'Ruptura', unidade: '%', baseline: 8, meta: 4, inicio: '2026-01-01', prazo: '2027-01-01' }] as Kr[];
  const leitura = (id: string, data: string, valor: number) => ({ id, objetivo_id: 'a', kr_id: 'k1', data, valor }) as Medicao;
  montar({ krs, medicoes: [leitura('m1', '2026-02-01', 8)] });
  expect(document.querySelector('[data-area="tend"]')).toBeNull();

  cleanup();
  montar({ krs, medicoes: [leitura('m1', '2026-02-01', 8), leitura('m2', '2026-03-01', 7)] });
  expect(celula('Disponibilidade', 'tend')?.textContent).toContain('melhorou');
  expect(celula('Margem', 'tend')?.textContent).toBe('—');
});

it('impacto declarado como zero sai como R$ 0, não como "Sem valor"', () => {
  montar({
    iniciativas: [
      { id: 'z1', objetivo_id: 'a', nome: 'Conformidade', status: 'concluida', impacto_rs: 0 },
      { id: 'z2', objetivo_id: 'b', nome: 'Fretes', status: 'concluida', impacto_rs: 10_000 },
    ] as Iniciativa[],
  });
  const imp = celula('Disponibilidade', 'imp')!;
  expect(within(imp).queryByRole('button', { name: 'Sem valor' })).toBeNull();
  expect(imp.textContent).toMatch(/R\$\s0/);
});

it('concluídas sem valor não viram "R$ 0" no total nem no cartão de impacto', () => {
  montar({
    iniciativas: [
      { id: 'v1', objetivo_id: 'a', nome: 'Sem valor 1', status: 'concluida', impacto_rs: null },
      { id: 'v2', objetivo_id: 'b', nome: 'Sem valor 2', status: 'concluida', impacto_rs: null },
      { id: 'v3', objetivo_id: 'c', nome: 'Com valor', status: 'em_execucao', impacto_rs: 1_000_000 },
    ] as Iniciativa[],
  });
  const total = document.querySelector('.objetivos-total [data-area="imp"]') as HTMLElement;
  expect(within(total).getByRole('button', { name: 'Sem valor' })).toBeTruthy();
  expect(total.textContent).toContain('R$ 1,0 mi em jogo');
  expect(total.textContent).not.toMatch(/R\$\s0\b/);

  const cartao = screen.getByRole('region', { name: 'De onde vem o impacto' });
  expect(cartao.textContent).not.toMatch(/R\$\s0\b/);
  expect(cartao.textContent).not.toContain('0%');
  expect(cartao.textContent).toContain('2 concluídas sem valor de impacto declarado');
});

it('sem iniciativa concluída o entregue do total é travessão, não R$ 0', () => {
  montar({
    iniciativas: [
      { id: 'v3', objetivo_id: 'c', nome: 'Com valor', status: 'em_execucao', impacto_rs: 500_000 },
    ] as Iniciativa[],
  });
  const total = document.querySelector('.objetivos-total [data-area="imp"]') as HTMLElement;
  expect(total.textContent?.startsWith('—')).toBe(true);
  expect(total.textContent).not.toMatch(/R\$\s0\b/);
});

it('a legenda dos riscos fica no alto da lista e nomeia cada cor dos quadradinhos, com a contagem', () => {
  montar();
  expect(document.querySelector('.objetivos-lista')!.firstElementChild!.contains(document.querySelector('.objetivos-legenda-item'))).toBe(true);
  const itens = [...document.querySelectorAll('.objetivos-legenda-item')].map(el => ({
    estado: el.querySelector('.ameaca-quadro')?.getAttribute('data-estado'),
    texto: el.textContent,
  }));
  // Estado com zero não pinta quadradinho, então também não entra na legenda.
  expect(itens).toEqual([
    { estado: 'em_tratamento', texto: 'Em tratamento 2' },
    { estado: 'neutralizado', texto: 'Neutralizado 1' },
  ]);
});
