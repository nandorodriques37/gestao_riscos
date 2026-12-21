import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import {
  alternarValor, filtroAtivo, opcoesDoFiltro,
  type DefColuna, type FiltrosPlanilha,
} from '../../lib/planilhaTarefas';

interface FiltroColunaProps {
  coluna: DefColuna;
  /** Linhas do recorte da aba, sem o filtro desta coluna. */
  base: EnrichedTaskRow[];
  filtros: FiltrosPlanilha;
  onFiltros: (f: FiltrosPlanilha) => void;
}

/**
 * O filtro do cabeçalho da coluna, como o da planilha: a lista de valores com
 * caixa de marcar e quantas linhas cada um tem. Nada marcado = todos.
 *
 * O painel sai por portal no `<body>`, em posição fixa: dentro da grade, que
 * rola nos dois sentidos, ele seria cortado pela borda dela.
 */
export function FiltroColuna({ coluna, base, filtros, onFiltros }: FiltroColunaProps) {
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const id = useId();
  const marcados = filtros[coluna.id] ?? [];
  const ativo = filtroAtivo(filtros, coluna.id);
  const opcoes = useMemo(() => (aberto ? opcoesDoFiltro(base, coluna.id) : []), [aberto, base, coluna.id]);

  useLayoutEffect(() => {
    if (!aberto || !botao.current) return;
    const r = botao.current.getBoundingClientRect();
    // Cabe na janela: o painel tem ~260px de largura.
    setPos({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 268)) });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (!painel.current?.contains(alvo) && !botao.current?.contains(alvo)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setAberto(false);
      botao.current?.focus();
    };
    const fechar = () => setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla, true);
    window.addEventListener('resize', fechar);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', tecla, true);
      window.removeEventListener('resize', fechar);
    };
  }, [aberto]);

  function mudar(valores: string[]) {
    const prox = { ...filtros };
    if (valores.length === 0) delete prox[coluna.id];
    else prox[coluna.id] = valores;
    onFiltros(prox);
  }

  const todos = opcoes.map(o => o.valor);

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="planilha-filtro"
        data-ativo={ativo || undefined}
        aria-label={ativo ? `Filtrar ${coluna.rotulo} (${marcados.length} marcados)` : `Filtrar ${coluna.rotulo}`}
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        title={ativo ? 'Filtro ativo' : 'Filtrar'}
        onClick={() => setAberto(v => !v)}
      >
        {ativo ? '▼' : '▾'}
      </button>
      {aberto && pos && createPortal(
        <div
          ref={painel}
          id={id}
          className="planilha-filtro-painel"
          role="group"
          aria-label={`Filtro de ${coluna.rotulo}`}
          style={{ top: pos.top, left: pos.left }}
        >
          <div className="planilha-filtro-topo">
            <strong>{coluna.rotulo}</strong>
            {ativo && (
              <button type="button" className="filter-count-acao" onClick={() => mudar([])}>Limpar</button>
            )}
          </div>
          {opcoes.length === 0 ? (
            <p className="planilha-filtro-vazio">Nada na tela para filtrar.</p>
          ) : (
            <ul className="planilha-filtro-lista">
              {opcoes.map(o => {
                const marcado = marcados.length === 0 || marcados.includes(o.valor);
                return (
                  <li key={o.valor}>
                    <label>
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => mudar(
                          // Partindo de "todos": desmarcar um é ficar com o resto.
                          marcados.length === 0
                            ? todos.filter(v => v !== o.valor)
                            : alternarValor(marcados, o.valor, todos),
                        )}
                      />
                      <span className="planilha-filtro-rotulo">{o.rotulo}</span>
                      <span className="planilha-filtro-n tabular">{o.n}</span>
                    </label>
                    <button
                      type="button"
                      className="planilha-filtro-so"
                      aria-label={`Só ${o.rotulo}`}
                      onClick={() => mudar([o.valor])}
                    >
                      só
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
