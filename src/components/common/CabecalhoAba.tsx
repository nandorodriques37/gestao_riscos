import { useContext, type ReactNode } from 'react';
import type { Tab } from '../../types';
import { kickerDe } from '../NavRail/secoes';
import { AcoesNoTopo } from './AcoesNoTopo';
import { MenuAcoes, type AcoesOcasionais } from './MenuAcoes';
import { RecorteContext } from './recorte';

export interface Vista<V extends string> {
  id: V;
  rotulo: string;
  /** Contagem ao lado do nome ("Revisão · 62"); zero não aparece. */
  n?: number;
  ajuda?: string;
}

interface CabecalhoAbaProps<V extends string> {
  aba: Tab;
  /** O achado, com número. O trecho em alarme vai em `<em>`. */
  titulo: ReactNode;
  /** Uma linha, com um fato que o título ainda não disse. */
  subtitulo?: ReactNode;
  /** No celular o subtítulo sai, salvo onde explica a própria aba ou, na Semana, o que o título não conta. */
  subtituloNoCelular?: boolean;
  /** De quem ou de que a vista fala (a pessoa da Semana), antes do subtítulo. */
  controle?: ReactNode;
  vistas?: { rotulo: string; valor: V; opcoes: readonly Vista<V>[]; onMudar: (v: V) => void };
  ocasionais?: AcoesOcasionais;
  /** O verbo da aba ("+ Nova tarefa"), sempre o último à direita. */
  principal?: { rotulo: string; onClick: () => void; desabilitado?: boolean; ajuda?: string };
  /** `<Insight acao>` da vista que abre a aba. Um recorte ativo toma o lugar. */
  faixa?: ReactNode;
}

/** "+ Nova tarefa" → "+ Nova" e "tarefa": na barra do topo só o começo cabe. */
function partesDoRotulo(rotulo: string): [string, string] {
  const [mais, verbo, ...resto] = rotulo.split(' ');
  return [`${mais} ${verbo}`, resto.join(' ')];
}

/**
 * O topo de toda aba: grupo e aba, título, subtítulo e, à direita dele, troca
 * de vista, ação ocasional e botão principal — nesta ordem, na mesma altura. A
 * vista que fala de alguém traz o seletor (`controle`) antes do subtítulo.
 * Logo abaixo cabe UMA coisa: a faixa "Comece por aqui" ou o aviso do recorte.
 * No celular a ação ocasional e o botão principal sobem para a barra do topo.
 *
 * Nenhuma aba monta o cabeçalho à mão. Quando cada uma montava o seu, a troca
 * de vista aparecia em sete alturas e a faixa, em seis (4.059px em Iniciativas).
 */
export function CabecalhoAba<V extends string>({
  aba, titulo, subtitulo, subtituloNoCelular, controle, vistas, ocasionais, principal, faixa,
}: CabecalhoAbaProps<V>) {
  const recorte = useContext(RecorteContext);
  const temOcasional = ocasionais !== undefined && ocasionais.acoes.length > 0;
  const [verbo, resto] = partesDoRotulo(principal?.rotulo ?? '');

  return (
    <>
      <header className="page-bar">
        <span className="page-kicker">{kickerDe(aba)}</span>
        <h1 className="page-title">{titulo}</h1>
        <div className="page-linha">
          {controle && <div className="page-controle sem-impressao">{controle}</div>}
          <div className="page-subtitle" data-fica={subtituloNoCelular || undefined}>{subtitulo}</div>
          {(vistas || temOcasional || principal) && (
            <div className="page-acoes sem-impressao">
              {vistas && (
                <div className="view-toggle page-vistas" role="group" aria-label={vistas.rotulo}>
                  {vistas.opcoes.map(v => (
                    <button
                      key={v.id}
                      type="button"
                      className={v.id === vistas.valor ? 'active' : ''}
                      aria-pressed={v.id === vistas.valor}
                      title={v.ajuda}
                      onClick={() => vistas.onMudar(v.id)}
                    >
                      {v.rotulo}{v.n ? ` · ${v.n}` : ''}
                    </button>
                  ))}
                </div>
              )}
              {(temOcasional || principal) && (
                <AcoesNoTopo className="page-botoes">
                  {temOcasional && <MenuAcoes {...ocasionais} />}
                  {principal && (
                    <button
                      type="button" className="btn btn-navy" aria-label={principal.rotulo}
                      onClick={principal.onClick} disabled={principal.desabilitado} title={principal.ajuda}
                    >
                      <span>{verbo} <span className="btn-resto">{resto}</span></span>
                    </button>
                  )}
                </AcoesNoTopo>
              )}
            </div>
          )}
        </div>
      </header>
      {recorte ? (
        <div className="context-banner" role="status">
          <span>{recorte.texto}</span>
          <button type="button" className="btn btn-ghost" onClick={recorte.limpar}>Limpar recorte</button>
        </div>
      ) : faixa}
    </>
  );
}
