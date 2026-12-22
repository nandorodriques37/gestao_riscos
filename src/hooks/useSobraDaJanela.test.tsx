// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSobraDaJanela } from './useSobraDaJanela';

let medir: () => void = () => {};
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(f: () => void) { medir = f; }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Tela({ comPe = false }: { comPe?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const pe = useRef<HTMLDivElement>(null);
  useSobraDaJanela(ref, '--sobra', pe);
  return (
    // A barra de baixo do celular é respiro do `.app-conteudo`; o da página, da `.tab-page`.
    <div className="app-conteudo" style={{ paddingBottom: '60px' }}>
      <div className="tab-page" style={{ paddingBottom: '16px' }}>
        <div data-testid="alvo" ref={ref} />
        {comPe && <div ref={pe} data-testid="pe" />}
      </div>
    </div>
  );
}

const alvo = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-testid="alvo"]')!;
const sobra = (c: HTMLElement) => alvo(c).style.getPropertyValue('--sobra');

it('desconta o que vem antes e os respiros de baixo, para a página não rolar junto', () => {
  const { container } = render(<Tela />);
  alvo(container).getBoundingClientRect = () => ({ top: 200.4 }) as DOMRect;
  medir();
  // 200,4 + 16 + 60 e a folga de 4, arredondado para cima.
  expect(sobra(container)).toBe('281px');
});

it('o pé, quando há, sai da conta com a distância até ele', () => {
  const { container } = render(<Tela comPe />);
  alvo(container).getBoundingClientRect = () => ({ top: 200, bottom: 700 }) as DOMRect;
  container.querySelector<HTMLElement>('[data-testid="pe"]')!.getBoundingClientRect = () => ({ top: 708, bottom: 740 }) as DOMRect;
  medir();
  // 200 + 16 + 60 + 4 + (740 - 700).
  expect(sobra(container)).toBe('320px');
});
