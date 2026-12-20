import type { Iniciativa, Kr } from '../../types';
import { LIMITE_KRS } from '../../types';
import { formatarData } from '../../lib/portfolioLabels';
import { listarFaltas } from '../../lib/planoUi';
import { KrBarra, PilulaConfianca } from './KrBarra';
import { SerieIndicador } from './SerieIndicador';
import { numeroIndicador, type KrDaLinha, type LinhaObjetivo } from './objetivosUi';

export interface AcoesKr {
  onNovoKr: () => void;
  onEditarKr: (kr: Kr) => void;
  onMedir: (kr: Kr) => void;
  onVincular: (kr: Kr) => void;
  onDesvincular: (iniciativa: Iniciativa, kr: Kr) => void;
  onAbrirIniciativa: (id: string) => void;
  onDeclarar: () => void;
}

/** "de 44 para 41 dias até 31/12/26". */
function trilhaEscrita({ kr, sufixo }: KrDaLinha): string {
  const partes = [
    `de ${numeroIndicador(kr.baseline)}${sufixo} para ${numeroIndicador(kr.meta)}${sufixo}`,
    kr.prazo ? `até ${formatarData(kr.prazo)}` : null,
  ];
  return partes.filter(Boolean).join(' ');
}

/** "44 dias em 26/09/26 · esperado hoje 41,3". */
function leituraEscrita({ ritmo, sufixo }: KrDaLinha): string {
  if (ritmo.atual == null || !ritmo.data) return 'Nenhuma leitura registrada';
  const esperado = ritmo.valorEsperado != null && ritmo.pct != null && ritmo.pct < 1
    ? ` · esperado hoje ${numeroIndicador(Math.round(ritmo.valorEsperado * 10) / 10)}${sufixo}`
    : '';
  return `${numeroIndicador(ritmo.atual)}${sufixo} em ${formatarData(ritmo.data)}${esperado}`;
}

/**
 * Os resultados-chave do objetivo aberto: cada KR com a régua, o ritmo, quem o
 * move e o que fazer a seguir. É a primeira pergunta do detalhe — "o número
 * andou?" —, agora respondida por KR, não por um indicador só.
 */
export function KrsDoObjetivo({ id, linha, acoes }: { id: string; linha: LinhaObjetivo; acoes: AcoesKr }) {
  const tituloId = `${id}-krs`;
  const { krs, pronto } = linha;

  return (
    <section className="objetivo-secao krs-secao" aria-labelledby={tituloId}>
      <div className="objetivo-rotulo">Resultados-chave</div>
      <h3 className="objetivo-secao-titulo" id={tituloId}>O número andou?</h3>

      {krs.length === 0 ? (
        <div className="kr-vazio">
          <p className="bento-sub">
            Sem KR. Objetivo sem número vira opinião no fim do trimestre — e sem ele a revisão
            não consegue dizer se as iniciativas renderam.
          </p>
          <div className="actions-row">
            <button type="button" className="btn btn-navy" onClick={acoes.onNovoKr}>Definir o primeiro KR</button>
          </div>
        </div>
      ) : (
        <ol className="kr-lista">
          {krs.map(k => <ItemKr key={k.kr.id} item={k} acoes={acoes} />)}
        </ol>
      )}

      {krs.length > 0 && (
        <div className="actions-row objetivo-secao-acoes">
          {krs.length < LIMITE_KRS ? (
            <button type="button" className="btn btn-ghost" onClick={acoes.onNovoKr}>+ KR</button>
          ) : (
            <span className="objetivo-nota">{LIMITE_KRS} KRs — o limite por objetivo</span>
          )}
        </div>
      )}

      {/* O sistema prova que a meta foi alcançada; declarar é sempre de
          quem responde pelo objetivo. Nada aqui muda o status sozinho. */}
      {pronto && (
        <div className="objetivo-pronto">
          <span>{krs.length === 1 ? 'O KR já cobriu todo o caminho até a meta.' : 'Todos os KRs já cobriram o caminho até a meta.'}</span>
          <button type="button" className="btn btn-navy" onClick={acoes.onDeclarar}>Declarar atingido</button>
        </div>
      )}
    </section>
  );
}

function ItemKr({ item, acoes }: { item: KrDaLinha; acoes: AcoesKr }) {
  const { kr, n, ritmo, movem, sufixo } = item;
  const nome = kr.titulo.trim() || 'KR sem título';
  return (
    <li className="kr-item" data-confianca={ritmo.confianca}>
      <div className="kr-cabeca">
        <span className="kr-num">KR {n}</span>
        <div className="kr-texto">
          <span className="kr-titulo">{nome}</span>
          {ritmo.faltam.length > 0 ? (
            <button type="button" className="nao-preenchido" onClick={() => acoes.onEditarKr(kr)}>
              Falta {listarFaltas(ritmo.faltam)}
            </button>
          ) : (
            <span className="kr-trilha">{trilhaEscrita(item)}</span>
          )}
        </div>
        <div className="kr-estado">
          <PilulaConfianca ritmo={ritmo} />
          {ritmo.leituraVencida && (
            <span className="badge" data-badge="atencao" title="A última leitura passou de 45 dias">Leitura vencida</span>
          )}
        </div>
      </div>

      <div className="kr-medida">
        <KrBarra ritmo={ritmo} />
        <span className="kr-leitura">{leituraEscrita(item)}</span>
      </div>

      {ritmo.serie.length > 1 && (
        <details className="kr-serie">
          <summary>Série · {ritmo.serie.length} leituras</summary>
          <SerieIndicador serie={ritmo.serie} baseline={kr.baseline} meta={kr.meta} sufixo={sufixo} />
        </details>
      )}

      <div className="kr-movem">
        <span className="objetivo-rotulo">O que move</span>
        {movem.length === 0 ? (
          <span className="kr-sem-iniciativa">Nenhuma iniciativa. Sem quem o mova, o número só muda por acaso.</span>
        ) : (
          <ul className="kr-iniciativas">
            {movem.map(i => (
              <li key={i.id}>
                <button type="button" className="link-ini" onClick={() => acoes.onAbrirIniciativa(i.id)}>
                  {i.nome || 'Iniciativa sem nome'}
                </button>
                <button
                  type="button"
                  className="kr-desvincular"
                  aria-label={`Desvincular ${i.nome || 'iniciativa'} do KR ${n}`}
                  title="Desvincular"
                  onClick={() => acoes.onDesvincular(i, kr)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="actions-row kr-acoes">
        <button type="button" className="btn btn-ghost" onClick={() => acoes.onMedir(kr)}>
          {ritmo.serie.length === 0 ? 'Registrar 1ª leitura' : '+ Leitura'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => acoes.onVincular(kr)}>Vincular iniciativa</button>
        <button type="button" className="btn btn-ghost" onClick={() => acoes.onEditarKr(kr)}>Editar KR</button>
      </div>
    </li>
  );
}
