// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CabecalhoAba } from './CabecalhoAba';
import { Insight } from './Insight';
import { RecorteContext } from './recorte';

afterEach(() => { cleanup(); });

const VISTAS = {
  rotulo: 'Modo de leitura dos riscos',
  valor: 'fila',
  opcoes: [{ id: 'fila', rotulo: 'Fila' }, { id: 'rastro', rotulo: 'Rastro', n: 23 }],
  onMudar: () => {},
};

describe('o cabeçalho é o mesmo em todas as abas', () => {
  it('o rótulo pequeno diz grupo e aba, e não repete o grupo de um destino só', () => {
    const { container, rerender } = render(<CabecalhoAba aba="objetivos" titulo="Título" />);
    const kicker = () => container.querySelector('.page-kicker')!.textContent;
    expect(kicker()).toBe('Direção · Plano');
    rerender(<CabecalhoAba aba="registro" titulo="Título" />);
    expect(kicker()).toBe('Riscos');
    rerender(<CabecalhoAba aba="triagem" titulo="Título" />);
    expect(kicker()).toBe('Triagem');
  });

  it('o achado é o título da página, para o leitor de tela também', () => {
    render(<CabecalhoAba aba="painel" titulo={<><em>52 elos soltos</em> travam a cadeia</>} />);
    expect(screen.getByRole('heading', { level: 1, name: '52 elos soltos travam a cadeia' })).toBeTruthy();
  });

  it('os controles seguem sempre a mesma ordem, com o botão principal por último', () => {
    render(
      <CabecalhoAba
        aba="registro"
        titulo="Título"
        principal={{ rotulo: '+ Novo risco', onClick: () => {} }}
        ocasionais={{ acoes: [{ rotulo: '↓ CSV', onClick: () => {} }] }}
        vistas={VISTAS}
      />,
    );
    const nomes = screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent);
    expect(nomes).toEqual(['Fila', 'Rastro · 23', '↓ CSV', 'Mais ações', '+ Novo risco']);
  });

  it('a troca de vista marca a atual e avisa a escolhida', async () => {
    const onMudar = vi.fn();
    render(<CabecalhoAba aba="registro" titulo="Título" vistas={{ ...VISTAS, onMudar }} />);
    const grupo = screen.getByRole('group', { name: 'Modo de leitura dos riscos' });
    expect(within(grupo).getByRole('button', { name: 'Fila' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(within(grupo).getByRole('button', { name: 'Rastro · 23' }));
    expect(onMudar).toHaveBeenCalledWith('rastro');
  });

  it('o subtítulo só fica no celular quando explica a própria aba', () => {
    const { container, rerender } = render(<CabecalhoAba aba="painel" titulo="T" subtitulo="6 objetivos" />);
    const sub = () => container.querySelector('.page-subtitle') as HTMLElement;
    expect(sub().textContent).toBe('6 objetivos');
    expect(sub().dataset.fica).toBeUndefined();
    rerender(<CabecalhoAba aba="anotacoes" titulo="T" subtitulo="Bloco de notas" subtituloNoCelular />);
    expect(sub().dataset.fica).toBe('true');
  });
});

describe('ação ocasional', () => {
  it('sozinha é o próprio botão; no celular fica atrás de "Mais ações"', async () => {
    const onClick = vi.fn();
    render(<CabecalhoAba aba="registro" titulo="T" ocasionais={{ acoes: [{ rotulo: '↓ CSV', onClick }] }} />);
    await userEvent.click(screen.getByRole('button', { name: '↓ CSV' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    await userEvent.click(screen.getByRole('menuitem', { name: '↓ CSV' }));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  function comMenu(extra = {}) {
    const imprimir = vi.fn(); const csv = vi.fn();
    render(
      <>
        <CabecalhoAba
          aba="painel" titulo="T"
          ocasionais={{
            rotulo: 'Exportar',
            acoes: [
              { rotulo: 'Imprimir', onClick: imprimir },
              { rotulo: '↓ CSV do portfólio', onClick: csv, desabilitada: true },
              { rotulo: '↓ Backup completo', onClick: () => {} },
            ],
            ...extra,
          }}
        />
        <button type="button">fora</button>
      </>,
    );
    return { imprimir, csv, botao: () => screen.getByRole('button', { name: /^(Exportar|Gerando)/ }) };
  }

  it('duas ou mais viram um menu, que fecha e devolve o foco depois da escolha', async () => {
    const { imprimir, botao } = comMenu();
    expect(botao().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
    await userEvent.click(botao());
    expect(botao().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Imprimir', '↓ CSV do portfólio', '↓ Backup completo']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Imprimir' }));
    expect(imprimir).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(botao());
  });

  it('abre no primeiro item e anda pelas setas, pulando o que está desabilitado', async () => {
    const { botao } = comMenu();
    botao().focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement?.textContent).toBe('Imprimir');
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement?.textContent).toBe('↓ Backup completo');
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement?.textContent).toBe('Imprimir');
    await userEvent.keyboard('{End}');
    expect(document.activeElement?.textContent).toBe('↓ Backup completo');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(botao());
  });

  it('clicar fora fecha sem escolher nada', async () => {
    const { imprimir, botao } = comMenu();
    await userEvent.click(botao());
    await userEvent.click(screen.getByRole('button', { name: 'fora' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(imprimir).not.toHaveBeenCalled();
  });

  it('enquanto uma ação roda, o botão diz qual e não abre', () => {
    const { botao } = comMenu({ ocupado: 'Gerando backup…' });
    expect(botao().textContent).toContain('Gerando backup…');
    expect((botao() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('embaixo do cabeçalho cabe uma coisa só', () => {
  const faixa = <Insight acao={{ rotulo: 'Fechar os 10', onClick: () => {} }}>feche os <b>10 riscos críticos</b>.</Insight>;

  it('a faixa "Comece por aqui" vem logo depois do cabeçalho', () => {
    const { container } = render(<CabecalhoAba aba="registro" titulo="T" faixa={faixa} />);
    expect(container.querySelector('.page-bar')!.nextElementSibling).toBe(screen.getByRole('note'));
  });

  it('quem chega por um atalho vê o aviso do recorte no lugar da faixa', async () => {
    const limpar = vi.fn();
    const { container } = render(
      <RecorteContext.Provider value={{ texto: 'Risco aberto sem tratamento: 12', limpar }}>
        <CabecalhoAba aba="registro" titulo="T" faixa={faixa} />
      </RecorteContext.Provider>,
    );
    expect(screen.queryByRole('note')).toBeNull();
    const aviso = screen.getByRole('status');
    expect(aviso.textContent).toContain('Risco aberto sem tratamento: 12');
    expect(container.querySelector('.page-bar')!.nextElementSibling).toBe(aviso);
    await userEvent.click(within(aviso).getByRole('button', { name: 'Limpar recorte' }));
    expect(limpar).toHaveBeenCalledTimes(1);
  });

  it('sem faixa e sem recorte não sobra nada', () => {
    const { container } = render(<CabecalhoAba aba="registro" titulo="T" />);
    expect(container.querySelector('.page-bar')!.nextElementSibling).toBeNull();
  });
});
