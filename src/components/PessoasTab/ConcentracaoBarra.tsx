import type { ReactNode } from 'react';
import type { ConcentracaoIniciativas } from '../../lib/portfolioMetrics';

/** Quantas fatias nomeadas a barra mostra; o resto vira "Outras N pessoas". */
const FATIAS_NOMEADAS = 5;

interface Fatia { chave: string; rotulo: string; n: number; posicao: number; semDono?: boolean }

/**
 * Quem é dono das iniciativas ativas: segmentos proporcionais, cada um com o
 * nome e o número ESCRITOS na legenda — a identidade nunca viaja só pela cor.
 * Estrutura e dados; o tom de cada segmento vem por `data-posicao` e é do CSS.
 */
export function ConcentracaoBarra({ conc, nota }: {
  conc: ConcentracaoIniciativas;
  /** O que a barra quer dizer, em uma frase. */
  nota?: ReactNode;
}) {
  if (conc.total === 0) return null;
  const nomeadas = conc.porDono.slice(0, FATIAS_NOMEADAS);
  const resto = conc.porDono.slice(FATIAS_NOMEADAS);
  const fatias: Fatia[] = nomeadas.map((f, i) => ({ chave: f.pessoa!.id, rotulo: f.pessoa!.nome, n: f.n, posicao: i }));
  const outras = resto.reduce((s, f) => s + f.n, 0);
  if (outras > 0) fatias.push({ chave: 'outras', rotulo: `Outras ${resto.length === 1 ? '1 pessoa' : `${resto.length} pessoas`}`, n: outras, posicao: FATIAS_NOMEADAS });
  if (conc.semDono > 0) fatias.push({ chave: 'sem-dono', rotulo: 'Sem dono', n: conc.semDono, posicao: FATIAS_NOMEADAS + 1, semDono: true });

  return (
    <section className="concentracao" aria-label="Quem é dono das iniciativas ativas">
      <div className="concentracao-titulo">
        Quem é dono das {conc.total} {conc.total === 1 ? 'iniciativa ativa' : 'iniciativas ativas'}
        <span className="concentracao-sub"> · aprovadas e em execução</span>
      </div>
      <div className="concentracao-barra" role="img" aria-label={fatias.map(f => `${f.rotulo}: ${f.n}`).join('; ')}>
        {fatias.map(f => (
          <span
            key={f.chave} className="concentracao-fatia" data-posicao={f.posicao} data-sem-dono={f.semDono || undefined}
            style={{ flexGrow: f.n }} title={`${f.rotulo} · ${f.n}`}
          >
            {/* O número dentro da fatia, quando ela tem largura para ele. */}
            <span className="concentracao-valor tabular">{f.n}</span>
          </span>
        ))}
      </div>
      <ul className="concentracao-legenda">
        {fatias.map(f => (
          <li key={f.chave} data-posicao={f.posicao} data-sem-dono={f.semDono || undefined}>
            <i className="concentracao-chave" aria-hidden="true" />
            <span>{f.rotulo}</span>
            <span className="tabular concentracao-n">{f.n}</span>
          </li>
        ))}
      </ul>
      {nota && <p className="concentracao-nota">{nota}</p>}
    </section>
  );
}
