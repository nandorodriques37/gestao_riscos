import { useId, useMemo, useState } from 'react';
import type { Iniciativa, Quadrant } from '../../types';
import { useSessionState } from '../../hooks/useSessionState';
import { formatarNota, plural } from '../../lib/portfolioLabels';
import { EmptyState } from '../common/EmptyState';
import type { LinhaIniciativa } from './iniciativasUi';
import {
  FILA_CURTA, LIMITE_QUADRANTE, NOME_QUADRANTE, VAO_NOME,
  lugarNoEixo, nomeDoItem, nomesQueCabem, pontosDaMatriz, type ItemDaFila,
} from './matriz';

const EIXO = [1, 2, 3, 4, 5];
const LIMITE = lugarNoEixo(LIMITE_QUADRANTE);

interface MatrizIniciativasProps {
  fila: ItemDaFila[];
  /** Abertas do mesmo recorte que ainda não têm nota: não há onde pô-las no gráfico. */
  semNota: LinhaIniciativa[];
  onAbrir: (id: string) => void;
  onAvaliar: (i: Iniciativa) => void;
}

/**
 * Onde o esforço rende mais: à esquerda, a dispersão; à direita, a fila na ordem
 * da nota. Uma cor só: o que separa as iniciativas é o lugar, e o número no
 * ponto diz quantas estão nele. Quadrante e ponto são o filtro da fila.
 */
export function MatrizIniciativas({ fila, semNota, onAbrir, onAvaliar }: MatrizIniciativasProps) {
  const base = useId();
  // Na sessão, como os filtros da Lista: abrir uma iniciativa e voltar não
  // pode custar refazer o recorte. Guarda o quadrante OU o ponto, nunca os dois.
  const [foco, setFoco] = useSessionState<string | null>('iniciativas.matriz.foco', null);
  const [todas, setTodas] = useSessionState('iniciativas.matriz.todas', false);
  const [sobre, setSobre] = useState<string | null>(null);

  const pontos = useMemo(() => pontosDaMatriz(fila), [fila]);
  const quadrante = foco && foco in NOME_QUADRANTE ? foco as Quadrant : null;
  // O ponto pode ter deixado de existir: alguém mudou a nota, ou o filtro da aba.
  const ponto = pontos.find(p => p.chave === foco) ?? null;
  const filtrada = quadrante != null || ponto != null;
  const acesos = useMemo(
    () => (filtrada ? new Set(pontos.filter(p => p === ponto || p.quadrante === quadrante).map(p => p.chave)) : null),
    [filtrada, pontos, ponto, quadrante],
  );

  const quantos = (q: Quadrant) => fila.filter(x => x.quadrante === q).length;
  const baixoVazio = fila.length > 0 && quantos('bp') + quantos('rv') === 0;
  const naFila = acesos ? fila.filter(x => acesos.has(x.ponto)) : fila;
  const visiveis = filtrada || todas ? naFila : naFila.slice(0, FILA_CURTA);
  const comEncerrada = fila.some(x => !x.linha.aberta);
  const alternar = (chave: string) => setFoco(atual => (atual === chave ? null : chave));

  return (
    <div className="matriz-vista links-curtos">
      <section className="card matriz-grafico" aria-labelledby={`${base}-g`}>
        <div className="matriz-topo">
          <h2 className="section-title" id={`${base}-g`}>
            Esforço × impacto
            {' '}<small>{comEncerrada ? plural(fila.length, 'iniciativa', 'iniciativas') : plural(fila.length, 'aberta', 'abertas')}</small>
          </h2>
          {pontos.some(p => p.itens.length > 1) && <span>número = iniciativas no mesmo ponto</span>}
        </div>
        <div className="matriz-quadro">
          <span className="matriz-eixo-y" aria-hidden="true">Impacto →</span>
          <div className="matriz-quads" role="group" aria-label="Quadrantes">
            {(['qw', 'ga', 'bp', 'rv'] as const).filter(q => !baixoVazio || q === 'qw' || q === 'ga').map(q => (
              <button
                key={q} type="button" className="matriz-quad" data-quadrante={q}
                aria-pressed={quadrante === q} disabled={quantos(q) === 0} onClick={() => alternar(q)}
              >
                {NOME_QUADRANTE[q]} · {quantos(q)}
              </button>
            ))}
          </div>
          <div className="matriz-plot">
            <div className="matriz-ganho" style={{ width: `${LIMITE}%`, height: `${100 - LIMITE}%` }} />
            {baixoVazio && (
              <div className="matriz-baixo" style={{ height: `${LIMITE}%` }}>
                <p>
                  Vazio: todas têm impacto {formatarNota(Math.min(...fila.map(x => x.impacto)))} ou mais.
                  <br />Hoje a matriz separa só pelo esforço.
                </p>
              </div>
            )}
            <div aria-hidden="true">
              {EIXO.map(v => (
                <span key={v}>
                  <i className="matriz-linha-v" style={{ left: `${lugarNoEixo(v)}%` }} />
                  <i className="matriz-linha-h" style={{ top: `${100 - lugarNoEixo(v)}%` }} />
                  <span className="matriz-tick" data-eixo="x" style={{ left: `${lugarNoEixo(v)}%` }}>{v}</span>
                  <span className="matriz-tick" data-eixo="y" style={{ top: `${100 - lugarNoEixo(v)}%` }}>{v}</span>
                </span>
              ))}
              <i className="matriz-linha-v" data-limite="" style={{ left: `${LIMITE}%` }} />
              <i className="matriz-linha-h" data-limite="" style={{ top: `${100 - LIMITE}%` }} />
              <span className="matriz-tick" data-eixo="x" data-limite="" style={{ left: `${LIMITE}%` }}>{formatarNota(LIMITE_QUADRANTE)}</span>
              <span className="matriz-tick" data-eixo="y" data-limite="" style={{ top: `${100 - LIMITE}%` }}>{formatarNota(LIMITE_QUADRANTE)}</span>
            </div>
            {pontos.map(p => (
              <button
                key={p.chave} type="button" className="matriz-ponto"
                aria-label={p.descricao} title={p.descricao} aria-pressed={p === ponto}
                data-apagado={(acesos && !acesos.has(p.chave)) || undefined} data-sobre={p.chave === sobre || undefined}
                style={{ left: `${p.xPct}%`, top: `${p.yPct}%`, width: p.tamanho, height: p.tamanho }}
                onClick={() => alternar(p.chave)}
                onMouseEnter={() => setSobre(p.chave)} onMouseLeave={() => setSobre(null)}
              >
                {p.itens.length > 1 && p.itens.length}
              </button>
            ))}
            {nomesQueCabem(pontos, sobre, acesos).map(({ ponto: p, xPct, acima }) => (
              <span
                key={p.chave} className="matriz-rotulo" data-acima={acima || undefined} aria-hidden="true"
                style={{ left: `${xPct}%`, top: `calc(${p.yPct}% ${acima ? '-' : '+'} ${p.tamanho / 2 + VAO_NOME}px)` }}
              >
                <span>{nomeDoItem(p.itens[0])}</span>
                {p.itens.length > 1 && <b>e mais {p.itens.length - 1}</b>}
              </span>
            ))}
          </div>
          <div className="matriz-eixo-x">
            <span aria-hidden="true">Esforço →</span>
            <small>2,5 ou mais = alto</small>
          </div>
        </div>
      </section>

      <section className="card matriz-fila" aria-labelledby={`${base}-f`}>
        <div className="matriz-topo">
          <h2 className="section-title" id={`${base}-f`}>
            {ponto ? `${plural(ponto.itens.length, 'iniciativa', 'iniciativas')} no ponto`
              : quadrante ? `${NOME_QUADRANTE[quadrante]} · ${naFila.length}` : 'Fila de prioridade'}
          </h2>
          {filtrada
            ? <button type="button" className="link-ini" onClick={() => setFoco(null)}>Limpar ×</button>
            : <span>impacto ÷ esforço + gravidade</span>}
        </div>
        {ponto && <p className="matriz-onde">Esforço {formatarNota(ponto.itens[0].esforco)}, impacto {formatarNota(ponto.itens[0].impacto)}.</p>}
        {naFila.length === 0 && (
          <EmptyState
            message="Nenhuma iniciativa avaliada neste recorte"
            hint="A Matriz mostra as abertas com nota. As concluídas entram pela Situação, em Filtros."
          />
        )}
        <ol>
          {visiveis.map(x => {
            const i = x.linha.iniciativa;
            return (
              <li key={i.id} data-sobre={x.ponto === sobre || undefined}>
                <button
                  type="button" id={`iniciativa-${i.id}`} onClick={() => onAbrir(i.id)}
                  onMouseEnter={() => setSobre(x.ponto)} onMouseLeave={() => setSobre(null)}
                >
                  <span className="matriz-n tabular">{x.posicao}</span>
                  <span className="matriz-nome" title={nomeDoItem(x)}>{nomeDoItem(x)}</span>
                  <span className="matriz-meta">
                    <span className="matriz-dono">{x.linha.dono}</span>
                    {' '}· <span className="tabular">{formatarNota(x.impacto)} ÷ {formatarNota(x.esforco)} + {formatarNota(x.gravidade)}</span>
                    {x.quadrante === 'qw' && quadrante !== 'qw' && <span className="matriz-etiqueta">Ganho rápido</span>}
                    {i.status === 'concluida' && <span className="badge" data-badge="ok">Concluída</span>}
                  </span>
                  <b className="matriz-nota tabular">{formatarNota(x.nota)}</b>
                </button>
              </li>
            );
          })}
        </ol>
        {!filtrada && naFila.length > FILA_CURTA && (
          <button type="button" className="matriz-mais" onClick={() => setTodas(v => !v)}>
            {todas ? `Mostrar só as ${FILA_CURTA} primeiras` : `Ver as ${naFila.length}`}
          </button>
        )}
        {semNota.length > 0 && !filtrada && (
          <p className="matriz-sem-nota">
            {semNota.length === 1 ? '1 aberta está fora, sem nota' : `${semNota.length} abertas estão fora, sem nota`} ·{' '}
            <button type="button" className="link-ini" onClick={() => onAvaliar(semNota[0].iniciativa)}>
              Avaliar “{semNota[0].iniciativa.nome || 'sem nome'}”{'\u00A0'}→
            </button>
          </p>
        )}
      </section>
    </div>
  );
}
