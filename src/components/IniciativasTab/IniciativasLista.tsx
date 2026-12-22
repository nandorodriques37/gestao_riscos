import { useId, type ReactNode } from 'react';
import type { Iniciativa, Kr, Marco, StatusIniciativa } from '../../types';
import { iniciativaAtiva } from '../../lib/portfolioMetrics';
import { ROTULO_FORMA_MARCO, dataPlanoMarco, formaDoMarco } from '../../lib/marcos';
import type { RitmoKr } from '../../lib/planoKr';
import {
  ROTULO_STATUS_INICIATIVA, formatarData, formatarMoeda, formatarNota,
} from '../../lib/portfolioLabels';
import { PilulaConfianca } from '../ObjetivosTab/KrBarra';
import { FaixaGrupo, type CorFaixa } from '../common/FaixaGrupo';
import { GlifoEstadoTarefa, type EstadoDaTarefa } from '../common/EstadoTarefa';
import { MarcoQuadrado } from './MarcoQuadrado';
import { dataCurta, type AgrupamentoIni, type GrupoDeLinhas, type LinhaIniciativa } from './iniciativasUi';

/** A forma do estado é a das tarefas: vazio, meio, cheio. A palavra vai sempre ao lado. */
const FORMA: Record<StatusIniciativa, EstadoDaTarefa> = {
  '': 'a_fazer', backlog: 'a_fazer', aprovada: 'a_fazer', cancelada: 'a_fazer',
  em_execucao: 'em_andamento', pausada: 'em_andamento', concluida: 'concluida',
};

/** Um KR na faixa do objetivo: a posição dele e o ritmo que o Plano calcula. */
export interface KrDaFaixa {
  kr: Kr;
  ritmo: RitmoKr;
}

interface Acoes {
  onAbrir: (id: string) => void;
  onEditar: (i: Iniciativa) => void;
  onEscolherKr: (i: Iniciativa) => void;
  onDefinirData: (m: Marco) => void;
  onIrAoPlano: () => void;
}

interface IniciativasListaProps extends Acoes {
  agrupamento: AgrupamentoIni;
  grupos: GrupoDeLinhas[];
  /** Concluídas e canceladas: fora dos grupos, no fim. */
  encerradas: LinhaIniciativa[];
  /** Grupos fechados, por `agrupamento:chave`. */
  recolhidos: string[];
  onAlternar: (chave: string) => void;
  encerradasAbertas: boolean;
  onAlternarEncerradas: () => void;
  krsDe: ReadonlyMap<string, KrDaFaixa[]>;
  /** A lista foi aberta para resolver KR: "escolher" vale para todas. */
  resolverKr: boolean;
  hoje: string;
}

/**
 * O portfólio, uma linha por iniciativa: o KR que ela move, quem responde, onde
 * está, o próximo marco, o fim planejado e a prioridade. Um cabeçalho de colunas
 * só, e não um por grupo. O que a faixa do grupo já diz não se repete na linha:
 * por objetivo, o objetivo; por responsável, a coluna dele.
 */
export function IniciativasLista({
  agrupamento, grupos, encerradas, recolhidos, onAlternar, encerradasAbertas, onAlternarEncerradas,
  krsDe, resolverKr, hoje, ...acoes
}: IniciativasListaProps) {
  const base = useId();
  const grupo = (g: { chave: string; titulo: string; cor: CorFaixa; linhas: LinhaIniciativa[]; direita?: ReactNode }, n: number, aberto: boolean, alternar: () => void) => (
    <div className="ini-grupo" role="group" aria-label={g.titulo} key={g.chave}>
      <FaixaGrupo
        como="h2"
        className="grupo-faixa"
        cor={g.cor}
        titulo={(
          <button type="button" className="grupo-toggle" aria-expanded={aberto} aria-controls={aberto ? `${base}-${n}` : undefined} onClick={alternar}>
            <span className="grupo-seta" aria-hidden="true">{aberto ? '▾' : '▸'}</span>
            {g.titulo}
          </button>
        )}
        contagem={<>{g.linhas.length}<span className="ini-unidade"> {g.linhas.length === 1 ? 'iniciativa' : 'iniciativas'}</span></>}
        direita={g.direita}
      />
      {aberto && (
        <div id={`${base}-${n}`}>
          {g.linhas.map(l => (
            <Linha key={l.iniciativa.id} linha={l} agrupamento={agrupamento} resolverKr={resolverKr} hoje={hoje} {...acoes} />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <section className="card ini-lista" data-sem-dono={agrupamento === 'dono' || undefined} aria-label="Portfólio de iniciativas">
      <div className="ini-colunas" aria-hidden="true">
        <span>Iniciativa · KR que move</span>
        {agrupamento !== 'dono' && <span>Responsável</span>}
        <span>Situação</span>
        <span>Marcos · o próximo</span>
        <span>Fim planejado</span>
        <span>Prioridade</span>
      </div>
      {grupos.map((g, n) => {
        const chave = `${agrupamento}:${g.chave}`;
        const cor: CorFaixa = g.falta ? 'alerta' : agrupamento === 'objetivo' ? 'objetivo' : 'iniciativa';
        const direita = resumoDoGrupo(g, agrupamento, krsDe.get(g.chave) ?? [], acoes.onIrAoPlano);
        return grupo({ ...g, chave, cor, direita }, n, !recolhidos.includes(chave), () => onAlternar(chave));
      })}
      {encerradas.length > 0 && grupo(
        { chave: 'encerradas', titulo: 'Encerradas', cor: 'petroleo', linhas: encerradas },
        grupos.length, encerradasAbertas, onAlternarEncerradas,
      )}
    </section>
  );
}

/** O que a faixa resume do grupo: o impacto somado e, conforme o recorte, os KRs ou a prioridade média. */
function resumoDoGrupo(g: GrupoDeLinhas, por: AgrupamentoIni, krs: KrDaFaixa[], onIrAoPlano: () => void): ReactNode {
  const partes: ReactNode[] = [];
  if (g.impacto != null) {
    partes.push(<span key="rs" className="tabular" title="Soma do impacto em R$ das iniciativas do grupo">{formatarMoeda(g.impacto)}</span>);
  }
  if (por === 'objetivo' && !g.falta) {
    if (krs.length === 0) {
      partes.push(<span key="sem">sem KR · <button type="button" className="link-ini" onClick={onIrAoPlano}>definir no Plano →</button></span>);
    }
    krs.forEach(({ kr, ritmo }, n) => {
      partes.push(<span key={kr.id} className="ini-kr-pilula" title={kr.titulo}>KR {n + 1} <PilulaConfianca ritmo={ritmo} /></span>);
    });
  }
  if (por === 'recurso' && g.prioridadeMedia != null) {
    partes.push(<span key="media">prioridade média <b className="tabular">{formatarNota(g.prioridadeMedia)}</b></span>);
  }
  return partes.length > 0 ? partes : undefined;
}

function Linha({ linha: l, agrupamento, resolverKr, hoje, onAbrir, onEditar, onEscolherKr, onDefinirData }: Omit<Acoes, 'onIrAoPlano'> & {
  linha: LinhaIniciativa; agrupamento: AgrupamentoIni; resolverKr: boolean; hoje: string;
}) {
  const i = l.iniciativa;
  // As encerradas misturam objetivos e donos: a faixa delas não diz nenhum dos dois.
  const comObjetivo = agrupamento !== 'objetivo' || !l.aberta;
  const comDono = agrupamento === 'dono' && !l.aberta;
  const oferecerKr = l.aberta && !l.kr && (resolverKr || (agrupamento === 'objetivo' && l.temKr));
  return (
    <div className="ini-linha" onClick={e => { if (!(e.target as Element).closest('button')) onAbrir(i.id); }}>
      <div className="ini-nome">
        <button type="button" id={`iniciativa-${i.id}`} className="ini-open" onClick={() => onAbrir(i.id)}>{i.nome || 'Iniciativa sem nome'}</button>
        <div className="ini-apoio">
          {comObjetivo && l.objetivo && <span title={l.objetivo}>{l.objetivo}</span>}
          {comDono && <span>{l.dono}</span>}
          {!l.objetivo && <button type="button" className="link-ini" onClick={() => onEditar(i)}>Vincular objetivo →</button>}
          {l.kr && <span title={l.kr.titulo}>Move KR {l.kr.n} · {l.kr.titulo || 'sem título'}</span>}
          {oferecerKr && <button type="button" className="link-ini" onClick={() => onEscolherKr(i)}>Não move KR · escolher →</button>}
        </div>
      </div>
      {agrupamento !== 'dono' && <div className="ini-dono"><span className="sr-only">Responsável: </span>{l.dono}</div>}
      <div className="ini-estado">
        <span className="estado-tarefa"><GlifoEstadoTarefa estado={FORMA[i.status]} />{ROTULO_STATUS_INICIATIVA[i.status]}</span>
        {l.apoio && <small>{l.apoio}</small>}
      </div>
      <div className="ini-marcos">
        <Marcos linha={l} hoje={hoje} onDefinirData={onDefinirData} />
      </div>
      <div className="ini-fim">
        <span className="ini-fim-rotulo">Fim </span>
        {l.fim ? <span className="tabular">{formatarData(l.fim)}</span>
          : iniciativaAtiva(i) ? <button type="button" className="nao-preenchido" onClick={() => onEditar(i)}>Não preenchido</button>
            : <span className="ini-travessao">—</span>}
        {l.atraso > 0 && <small data-alerta="true">{l.atraso === 1 ? 'venceu ontem' : `venceu há ${l.atraso} dias`}</small>}
      </div>
      <div className="ini-nota" title="Impacto ÷ esforço + gravidade, até 10.">
        <span className="sr-only">Prioridade: </span>
        {l.nota != null ? <b className="tabular">{formatarNota(l.nota)}</b>
          : l.aberta ? <button type="button" className="nao-preenchido" onClick={() => onEditar(i)}>Avaliar</button>
            : <span className="ini-travessao">—</span>}
      </div>
    </div>
  );
}

/** Os quadradinhos dizem quantos passaram; embaixo, UMA linha: o que falta ou o próximo. */
function Marcos({ linha: l, hoje, onDefinirData }: { linha: LinhaIniciativa; hoje: string; onDefinirData: (m: Marco) => void }) {
  if (l.marcos.length === 0) return <small data-alerta={l.semMarco || undefined}>sem marco</small>;
  const { semData, proximo } = l;
  const data = dataPlanoMarco(proximo);
  return (
    <>
      <span
        className="marco-stepper" role="img" aria-label={`${l.entregues} de ${l.marcos.length} marcos entregues`}
        title={l.marcos.map(m => `${m.nome || 'Marco sem nome'}: ${ROTULO_FORMA_MARCO[formaDoMarco(m, hoje, proximo?.id)]}`).join('\n')}
      >
        {l.marcos.map(m => <MarcoQuadrado key={m.id} forma={formaDoMarco(m, hoje, proximo?.id)} />)}
        <span className="marco-stepper-n tabular">{l.entregues}/{l.marcos.length}</span>
      </span>
      {semData
        ? <button type="button" className="link-ini" onClick={() => onDefinirData(semData)}>“{semData.nome || 'Marco'}”: definir data{'\u00A0'}→</button>
        : proximo
          ? <small title={proximo.nome}>{data && `${dataCurta(data, hoje)} · `}{proximo.nome || 'marco sem nome'}</small>
          : l.aberta && <small>todos entregues</small>}
    </>
  );
}
