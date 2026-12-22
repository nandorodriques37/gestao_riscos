import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useSessionState } from '../../hooks/useSessionState';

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
  /** Segunda fileira: a contagem, a legenda, a ordem. */
  children?: ReactNode;
}

/**
 * A barra de uma lista de trabalho: o recorte que se usa toda semana em pílulas
 * com contagem, a busca ("/" leva a ela) e o resto dobrado atrás de "Filtros",
 * que diz quantos estão ativos. Uma só para Iniciativas e Riscos; o desenho mora
 * em `rol.css`.
 *
 * Acompanha a rolagem e muda de altura (quebra, filtros abertos), então conta a
 * própria medida à página (`--barra-h`): o cabeçalho das colunas para sob ela.
 */
export function BarraDeLista<P extends string>({
  rotulo, pilulas, ativa, onPilula, busca, filtros, ativos, onLimpar, chave, children,
}: BarraDeListaProps<P>) {
  const [abertos, setAbertos] = useSessionState(chave, false);
  const campo = useRef<HTMLInputElement>(null);

  // Só com o foco fora de campo e sem diálogo aberto: lá a barra é texto, e o
  // foco preso do modal brigaria com uma busca que está atrás dele.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      campo.current?.focus();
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
        <div className="rol-pilulas" role="group" aria-label={rotulo}>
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
        <div className="rol-busca">
          <input
            ref={campo} className="search-input" aria-label={busca.rotulo} placeholder={`${busca.dica}  /`}
            value={busca.valor} onChange={e => busca.onMudar(e.target.value)}
          />
          <button type="button" className="btn btn-ghost" aria-expanded={abertos} onClick={() => setAbertos(!abertos)}>
            Filtros{ativos > 0 ? ` · ${ativos}` : ''} <span className="seta-menu" aria-hidden="true" />
          </button>
          {(ativos > 0 || busca.valor) && <button type="button" className="btn btn-ghost" onClick={onLimpar}>Limpar</button>}
        </div>
      </div>
      {children}
      {abertos && <div className="rol-filtros">{filtros}</div>}
    </div>
  );
}
