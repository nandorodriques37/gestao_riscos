// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarraDeLista } from './BarraDeLista';

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Barra({ ativos = 0, onLimpar = () => {}, onPilula, children }: {
  ativos?: number; onLimpar?: () => void; onPilula?: (id: string) => void; children?: React.ReactNode;
}) {
  const [ativa, setAtiva] = useState('');
  const [busca, setBusca] = useState('');
  return (
    <div data-testid="pagina">
      <BarraDeLista
        chave="teste.filtros"
        rotulo="Estado"
        pilulas={[
          { id: '', rotulo: 'Todos', n: 12 },
          { id: 'a', rotulo: 'Prontos', n: 0, ajuda: 'Só falta fechar' },
          { id: 'b', rotulo: 'Minhas', desabilitada: true },
        ]}
        ativa={ativa}
        onPilula={id => { setAtiva(id); onPilula?.(id); }}
        busca={{ rotulo: 'Buscar riscos', dica: 'Buscar risco', valor: busca, onMudar: setBusca }}
        ativos={ativos}
        onLimpar={onLimpar}
        filtros={<label>Área<select><option>Todas</option></select></label>}
      >
        {children}
      </BarraDeLista>
    </div>
  );
}
const pilula = (name: string | RegExp) => within(screen.getByRole('group', { name: 'Estado' })).getByRole('button', { name });

describe('pílulas', () => {
  it('dizem quantos, inclusive zero, e qual está escolhida', () => {
    render(<Barra />);
    expect(pilula('Todos12').getAttribute('aria-pressed')).toBe('true');
    expect(pilula('Prontos0').getAttribute('aria-pressed')).toBe('false');
    expect(pilula('Prontos0').title).toBe('Só falta fechar');
    expect((pilula('Minhas') as HTMLButtonElement).disabled).toBe(true);
  });

  it('clicar na escolhida volta para a primeira', () => {
    const onPilula = vi.fn();
    render(<Barra onPilula={onPilula} />);
    fireEvent.click(pilula(/Prontos/));
    fireEvent.click(pilula(/Prontos/));
    expect(onPilula.mock.calls).toEqual([['a'], ['']]);
  });
});

describe('busca', () => {
  it('"/" leva o foco à busca, sem escrever a barra nela', () => {
    render(<Barra />);
    const tecla = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    document.body.dispatchEvent(tecla);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Buscar riscos' }));
    expect(tecla.defaultPrevented).toBe(true);
  });

  it('dentro de um campo ou com um diálogo aberto, "/" é só uma barra', () => {
    render(<><Barra /><textarea aria-label="Texto" /></>);
    const busca = screen.getByRole('textbox', { name: 'Buscar riscos' });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Texto' }), { key: '/' });
    expect(document.activeElement).not.toBe(busca);
    // O foco preso do modal brigaria com a busca, que está atrás dele.
    render(<div role="dialog"><button type="button">Salvar</button></div>);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Salvar' }), { key: '/' });
    expect(document.activeElement).not.toBe(busca);
  });
});

describe('busca no celular', () => {
  // A lupa e o campo ficam no DOM; quem mostra cada um é a largura (rol.css).
  const lupa = () => screen.getByRole('button', { name: 'Buscar riscos' });
  const campo = () => screen.getByRole('textbox', { name: 'Buscar riscos' });

  it('a lupa abre o campo e leva o foco a ele', () => {
    render(<Barra />);
    expect(lupa().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(lupa());
    expect(document.activeElement).toBe(campo());
    expect(screen.getByRole('button', { name: 'Sair da busca' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('sair da busca limpa o texto, devolve as pílulas e o foco à lupa', () => {
    render(<Barra />);
    fireEvent.click(lupa());
    fireEvent.change(campo(), { target: { value: 'caixa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sair da busca' }));
    expect((campo() as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(lupa());
  });

  it('com texto o campo não se esconde: a lista filtrada não pode parecer curta', () => {
    render(<Barra />);
    fireEvent.change(campo(), { target: { value: 'caixa' } });
    expect(screen.getByRole('button', { name: 'Sair da busca' })).toBeTruthy();
  });

  it('"/" abre o campo antes de levar o foco', () => {
    render(<Barra />);
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(campo());
    expect(screen.getByRole('button', { name: 'Sair da busca' })).toBeTruthy();
  });
});

it('a dica da busca não ensina a tecla no meio do texto', () => {
  render(<Barra />);
  expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe('Buscar risco');
});

it('a pílula escolhida entra na vista quando a fileira rola', () => {
  const medida = (nome: 'offsetLeft' | 'offsetWidth' | 'clientWidth', valor: (el: HTMLElement) => number) => (
    vi.spyOn(HTMLElement.prototype, nome, 'get').mockImplementation(function (this: HTMLElement) { return valor(this); })
  );
  const espioes = [
    medida('offsetLeft', el => (el.textContent?.startsWith('Prontos') ? 300 : 0)),
    medida('offsetWidth', () => 80),
    medida('clientWidth', () => 200),
  ];
  render(<Barra />);
  const fileira = screen.getByRole('group', { name: 'Estado' });
  expect(fileira.scrollLeft).toBe(0);
  fireEvent.click(pilula(/Prontos/));
  // Inteira na tela: 300 a 380 numa janela de 200.
  expect(fileira.scrollLeft).toBeGreaterThanOrEqual(180);
  expect(fileira.scrollLeft).toBeLessThanOrEqual(300);
  fireEvent.click(pilula(/Todos/));
  expect(fileira.scrollLeft).toBe(0);
  espioes.forEach(e => e.mockRestore());
});

describe('filtros', () => {
  it('nascem dobrados, dizem quantos recortam e continuam abertos na volta', () => {
    const { unmount } = render(<Barra ativos={2} />);
    expect(screen.queryByRole('combobox', { name: 'Área' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filtros · 2', expanded: false }));
    expect(screen.getByRole('combobox', { name: 'Área' })).toBeTruthy();
    unmount();
    render(<Barra />);
    expect(screen.getByRole('button', { name: 'Filtros', expanded: true })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Área' })).toBeTruthy();
  });

  it('"Limpar" só aparece quando há o que limpar', () => {
    const onLimpar = vi.fn();
    const { rerender } = render(<Barra onLimpar={onLimpar} />);
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar riscos' }), { target: { value: 'caixa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onLimpar).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar riscos' }), { target: { value: '' } });
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    rerender(<Barra ativos={1} onLimpar={onLimpar} />);
    expect(screen.getByRole('button', { name: 'Limpar' })).toBeTruthy();
  });
});

it('conta a própria altura à página, para o cabeçalho das colunas parar sob ela', () => {
  let avisar = () => {};
  vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { avisar = f; } observe() {} disconnect() {} });
  const altura = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(64);
  render(<Barra />);
  const pagina = screen.getByTestId('pagina');
  expect(pagina.style.getPropertyValue('--barra-h')).toBe('64px');
  altura.mockReturnValue(118);
  avisar();
  expect(pagina.style.getPropertyValue('--barra-h')).toBe('118px');
  altura.mockRestore();
});

it('a segunda fileira, quando existe, fica entre a busca e os filtros', () => {
  render(<Barra><p>24 iniciativas</p></Barra>);
  fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
  const ordem = [screen.getByRole('textbox'), screen.getByText('24 iniciativas'), screen.getByRole('combobox')];
  expect(ordem[0].compareDocumentPosition(ordem[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(ordem[1].compareDocumentPosition(ordem[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
