import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useSessionState } from '../../hooks/useSessionState';

/** Folga entre a pílula escolhida e a borda da fileira que rola. */
const FOLGA_PILULA = 32;

interface Pilula<P extends string> {
  id: P;
  rotulo: string;
  /** Quantas linhas ela mostra. Fica sem número quando não há como contar. */
  n?: number;
  ajuda?: string;
  desabilitada?: boolean;
}

interface BarraDeListaProps<P extends string> {
  /** O que as pílulas escolhem ("Visões salvas", "Estado do risco"). */
  rotulo: string;
  /** A primeira é a ausência de recorte ("Todas"): clicar na escolhida volta a ela. */
  pilulas: readonly Pilula<P>[];
  ativa: P;
  onPilula: (id: P) => void;
  busca: { rotulo: string; dica: string; valor: string; onMudar: (texto: string) => void };
  /** Os campos do painel "Filtros". */
  filtros: ReactNode;
  /** Quantos deles recortam agora — vira o número no botão. */
  ativos: number;
  onLimpar: () => void;
  /** Onde a sessão guarda se o painel está aberto. */
  chave: string;
  /** Segunda fileira: a contagem, a legenda, a ordem. Como função, recebe como fechar o painel. */
  children?: ReactNode | ((fecharFiltros: () => void) => ReactNode);
}

/**
 * A barra de uma lista de trabalho: o recorte que se usa toda semana em pílulas
 * com contagem, a busca ("/" leva a ela) e o resto dobrado atrás de "Filtros",
 * que diz quantos estão ativos. Uma só para Tarefas, Iniciativas e Riscos; o
 * desenho mora em `rol.css`. No celular ela é uma fileira: as pílulas rolam de
 * lado e o campo mora atrás da lupa.
 *
 * Acompanha a rolagem e muda de altura (quebra, filtros abertos), então conta a
 * própria medida à página (`--barra-h`): o cabeçalho das colunas para sob ela.
 */
export function BarraDeLista<P extends string>({
  rotulo, pilulas, ativa, onPilula, busca, filtros, ativos, onLimpar, chave, children,
}: BarraDeListaProps<P>) {
  const [abertos, setAbertos] = useSessionState(chave, false);
  const [buscando, setBuscando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const lupa = useRef<HTMLButtonElement>(null);
  const filtrar = useRef<HTMLButtonElement>(null);
  const fileira = useRef<HTMLDivElement>(null);
  // Com texto o campo não se esconde: a lista filtrada pareceria só curta.
  const campoAberto = buscando || busca.valor !== '';

  /** O foco só pega em campo já à vista, e no iPhone só dentro do toque. */
  function abrirBusca() {
    flushSync(() => setBuscando(true));
    campo.current?.focus();
  }

  function sairDaBusca() {
    busca.onMudar('');
    setBuscando(false);
    lupa.current?.focus();
  }

  /** Quem pediu pode sumir junto com o painel: o foco volta para "Filtros". */
  function fecharFiltros() {
    setAbertos(false);
    filtrar.current?.focus();
  }

  // A escolhida pode estar fora da vista na fileira que rola.
  useEffect(() => {
    const caixa = fileira.current;
    const pilula = caixa?.querySelector<HTMLElement>('.active');
    if (!caixa || !pilula) return;
    const inicio = pilula.offsetLeft - caixa.offsetLeft;
    const fim = inicio + pilula.offsetWidth;
    if (inicio < caixa.scrollLeft) caixa.scrollLeft = Math.max(0, inicio - FOLGA_PILULA);
    else if (fim > caixa.scrollLeft + caixa.clientWidth) caixa.scrollLeft = fim - caixa.clientWidth + FOLGA_PILULA;
  }, [ativa]);

  // Só com o foco fora de campo e sem diálogo aberto: lá a barra é texto, e o
  // foco preso do modal brigaria com uma busca que está atrás dele.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      abrirBusca();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const medir = useCallback((barra: HTMLDivElement | null) => {
    const pagina = barra?.parentElement;
    if (!barra || !pagina || typeof ResizeObserver === 'undefined') return;
    const contar = () => pagina.style.setProperty('--barra-h', `${barra.offsetHeight}px`);
    contar();
    const observador = new ResizeObserver(contar);
    observador.observe(barra);
    return () => observador.disconnect();
  }, []);

  return (
    <div className="card rol-barra" data-filtros={abertos || undefined} ref={medir}>
      <div className="rol-barra-1">
        <div className="rol-pilulas" role="group" aria-label={rotulo} ref={fileira}>
          {pilulas.map(p => (
            <button
              key={p.id}
              type="button"
              className={`filter-pill${ativa === p.id ? ' active' : ''}`}
              aria-pressed={ativa === p.id}
              disabled={p.desabilitada}
              title={p.ajuda}
              onClick={() => onPilula(ativa === p.id ? pilulas[0].id : p.id)}
            >
              {p.rotulo}
              {p.n !== undefined && <b className="rol-pilula-n tabular">{p.n}</b>}
            </button>
          ))}
        </div>
        <div className="rol-busca" data-aberta={campoAberto || undefined}>
          <button
            ref={lupa} type="button" className="rol-icone rol-lupa" aria-expanded={campoAberto}
            aria-label={campoAberto ? 'Sair da busca' : busca.rotulo} onClick={campoAberto ? sairDaBusca : abrirBusca}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {campoAberto ? <path d="M6 6l12 12M18 6L6 18" /> : <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>}
            </svg>
          </button>
          <input
            ref={campo} className="search-input" aria-label={busca.rotulo} placeholder={busca.dica}
            value={busca.valor} onChange={e => busca.onMudar(e.target.value)} onFocus={() => setBuscando(true)}
          />
          <kbd className="rol-atalho" aria-hidden="true">/</kbd>
          <button
            ref={filtrar} type="button" className="btn btn-ghost rol-filtrar" aria-expanded={abertos}
            aria-label={`Filtros${ativos > 0 ? ` · ${ativos}` : ''}`} onClick={() => setAbertos(!abertos)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M7 12h10M10 17h4" />
            </svg>
            <span className="rol-filtrar-texto">Filtros</span>
            {ativos > 0 && <b className="rol-filtrar-n tabular">{ativos}</b>}
            <span className="seta-menu" aria-hidden="true" />
          </button>
          {(ativos > 0 || busca.valor) && <button type="button" className="btn btn-ghost rol-limpar" onClick={onLimpar}>Limpar</button>}
        </div>
      </div>
      {typeof children === 'function' ? children(fecharFiltros) : children}
      {abertos && <div className="rol-filtros">{filtros}</div>}
    </div>
  );
}
