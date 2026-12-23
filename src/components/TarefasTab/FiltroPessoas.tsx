import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { alternarDono, type OpcaoDono } from '../../lib/agrupamentoDono';
import { chaveDoNome } from '../../lib/nomes';

/** A largura do painel em `primitives.css`, que encolhe na tela estreita: decide para que lado ele abre. */
const larguraDoPainel = () => Math.min(320, window.innerWidth - 32);

interface FiltroPessoasProps {
  opcoes: OpcaoDono[];
  /** Lista vazia = todas as pessoas, como no filtro de status. */
  selecionados: string[];
  onChange: (ids: string[]) => void;
}

/**
 * O campo Pessoas dos filtros de Tarefas. Quem quer só o que é seu usa a pílula
 * "Minhas".
 *
 * É um painel, não um `<select multiple>`: com uma dúzia de pessoas a busca e o
 * número de tarefas abertas ao lado do nome são o que torna a escolha rápida, e
 * o select nativo não mostra nenhum dos dois.
 */
export function FiltroPessoas({ opcoes, selecionados, onChange }: FiltroPessoasProps) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  // O painel é mais largo que o campo: abre para o lado onde cabe, senão vaza
  // pela borda da janela.
  const [alinhamento, setAlinhamento] = useState<'inicio' | 'fim'>('inicio');
  const wrapRef = useRef<HTMLDivElement>(null);
  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const painelId = `${id}-painel`;

  const todos = useMemo(() => opcoes.map(o => o.id), [opcoes]);
  // Ficha que sumiu (mesclada, excluída) não conta: senão o botão diria
  // "3 de 8" com só duas pessoas de fato no recorte.
  const ativos = selecionados.filter(id => todos.includes(id));
  const recorte = ativos.length > 0;
  const marcada = (id: string) => !recorte || ativos.includes(id);

  const visiveis = useMemo(() => {
    const q = chaveDoNome(busca);
    return q ? opcoes.filter(o => chaveDoNome(o.nome).includes(q)) : opcoes;
  }, [opcoes, busca]);

  // Fecha no Esc e no clique fora, devolvendo o foco ao gatilho — o mesmo
  // contrato do menu "Mover para" do quadro.
  useEffect(() => {
    if (!aberto) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setAberto(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setAberto(false);
      gatilhoRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [aberto]);

  useEffect(() => { if (!aberto) setBusca(''); }, [aberto]);

  return (
    <div className="filtro-pessoas" ref={wrapRef}>
      <span id={`${id}-rotulo`}>Pessoas</span>
      <button
        ref={gatilhoRef}
        id={`${id}-gatilho`}
        type="button"
        className="filtro-pessoas-gatilho"
        aria-labelledby={`${id}-rotulo ${id}-gatilho`}
        data-ativo={recorte || undefined}
        aria-expanded={aberto}
        aria-haspopup="dialog"
        aria-controls={aberto ? painelId : undefined}
        onClick={() => {
          const r = gatilhoRef.current?.getBoundingClientRect();
          if (r) setAlinhamento(r.left + larguraDoPainel() > window.innerWidth ? 'fim' : 'inicio');
          setAberto(v => !v);
        }}
      >
        <span className="tabular">{recorte ? `${ativos.length} de ${todos.length}` : 'Todas as pessoas'}</span>
        <span className="seta-menu" aria-hidden="true" />
      </button>

      {aberto && (
        <div className="filtro-pessoas-painel" data-alinhamento={alinhamento} id={painelId} role="dialog" aria-label="Filtrar por pessoa">
          <input
            className="search-input"
            type="search"
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar pessoa"
            aria-label="Buscar pessoa"
            autoFocus
          />
          <div className="filtro-pessoas-atalhos">
            <button type="button" onClick={() => onChange([])} disabled={!recorte}>Todas</button>
          </div>
          <ul className="filtro-pessoas-lista">
            {visiveis.map(o => (
              <li key={o.id} className="filtro-pessoas-item" data-sem-dono={o.semDono || undefined}>
                {/* A caixa SOMA (ou tira) a pessoa do recorte; o nome escolhe SÓ
                    ela e fecha o painel. Filtrar uma pessoa custava N−1 cliques
                    desmarcando as outras. */}
                <input
                  type="checkbox"
                  checked={marcada(o.id)}
                  aria-label={o.nome}
                  onChange={() => onChange(alternarDono(ativos, o.id, todos))}
                />
                <button
                  type="button"
                  className="filtro-pessoas-nome"
                  aria-label={`Só ${o.nome}`}
                  title={`Mostrar só ${o.nome}`}
                  onClick={() => { onChange([o.id]); setAberto(false); gatilhoRef.current?.focus(); }}
                >
                  {o.nome}
                </button>
                <span className="filtro-pessoas-qtd tabular" aria-label={`${o.abertas} abertas`}>{o.abertas}</span>
              </li>
            ))}
            {visiveis.length === 0 && <li className="filtro-pessoas-vazio">Ninguém com esse nome</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
