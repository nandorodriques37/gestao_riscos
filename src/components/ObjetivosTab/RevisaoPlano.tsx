import { useState } from 'react';
import type { Iniciativa, Kr, Objetivo } from '../../types';
import { TIPOS_PINO, pinosPorTipo, type PinoRevisao, type TipoPino } from '../../lib/planoKr';
import { PINOS, acaoDoPino, textoDoMotivo } from '../../lib/planoUi';
import { FaixaGrupo, type CorFaixa } from '../common/FaixaGrupo';
import { EmptyState } from '../common/EmptyState';

/** Linhas por grupo antes do "Mostrar todos". Pauta de reunião, não relatório. */
const VISIVEIS_POR_GRUPO = 8;

/**
 * Elo partido é laranja (lacuna, data vencida); o resto leva a cor da camada
 * que resolve. A cor nunca anda só: o nome do grupo e a contagem estão escritos.
 */
const COR_DO_PINO: Record<TipoPino, CorFaixa> = {
  meta_vaga: 'objetivo',
  lacuna: 'alerta',
  vinculo_fraco: 'iniciativa',
  leitura: 'objetivo',
  datas: 'alerta',
  dono: 'petroleo',
};

interface RevisaoPlanoProps {
  pinos: PinoRevisao[];
  objetivos: Objetivo[];
  krs: Kr[];
  iniciativas: Iniciativa[];
  /** "KR 2" — a posição do KR dentro do objetivo. */
  rotuloDoKr: (kr: Kr) => string;
  /** O botão do pino: abre o que resolve. */
  onAgir: (p: PinoRevisao) => void;
  /** O nome do registro: leva até ele. */
  onAbrir: (p: PinoRevisao) => void;
}

interface Nomeado {
  nome: string;
  apoio: string | null;
}

/**
 * A vista Revisão: os pinos do plano agrupados na ordem da pauta — primeiro o
 * que impede medir, por último o dono. Cada linha diz o registro, o motivo e o
 * verbo de quem resolve. A regra é fixa (`revisaoDoPlano`); aqui só se escreve.
 */
export function RevisaoPlano({ pinos, objetivos, krs, iniciativas, rotuloDoKr, onAgir, onAbrir }: RevisaoPlanoProps) {
  const [abertos, setAbertos] = useState<Set<TipoPino>>(new Set());
  const objPorId = new Map(objetivos.map(o => [o.id, o]));
  const krPorId = new Map(krs.map(k => [k.id, k]));
  const iniPorId = new Map(iniciativas.map(i => [i.id, i]));
  const nomeObj = (id: string | null) => (id ? objPorId.get(id)?.descricao || 'Objetivo sem nome' : 'Sem objetivo');

  function nomear(p: PinoRevisao): Nomeado {
    if (p.camada === 'objetivo') return { nome: nomeObj(p.id), apoio: null };
    if (p.camada === 'kr') {
      const kr = krPorId.get(p.id);
      return {
        nome: kr ? `${rotuloDoKr(kr)} · ${kr.titulo || 'sem título'}` : 'KR',
        apoio: nomeObj(p.objetivo_id),
      };
    }
    const ini = iniPorId.get(p.id);
    return { nome: ini?.nome || 'Iniciativa sem nome', apoio: nomeObj(p.objetivo_id) };
  }

  if (pinos.length === 0) {
    return (
      <div className="card">
        <EmptyState
          message="Nenhum pino na revisão"
          hint="Todo objetivo ativo tem KR com régua, leitura em dia e iniciativa que o move; nenhuma iniciativa aberta está com data vencida."
        />
      </div>
    );
  }

  const porTipo = pinosPorTipo(pinos);
  const semPino = TIPOS_PINO.filter(t => porTipo.get(t)!.length === 0);

  return (
    <section className="card revisao-plano" aria-label="Revisão do plano">
      {TIPOS_PINO.filter(t => porTipo.get(t)!.length > 0).map(tipo => {
        const lista = porTipo.get(tipo)!;
        const todos = abertos.has(tipo);
        const visiveis = todos ? lista : lista.slice(0, VISIVEIS_POR_GRUPO);
        const texto = PINOS[tipo];
        return (
          <div className="revisao-grupo" key={tipo}>
            <FaixaGrupo titulo={texto.rotulo} contagem={lista.length} cor={COR_DO_PINO[tipo]} como="h3" />
            <p className="revisao-regra">{texto.regra}</p>
            <ul className="revisao-lista">
              {visiveis.map(p => {
                const { nome, apoio } = nomear(p);
                return (
                  <li className="revisao-linha" key={`${p.motivo}-${p.id}`} data-camada={p.camada}>
                    <span className="revisao-camada" aria-hidden="true" />
                    <span className="revisao-texto">
                      <button type="button" className="link-ini revisao-nome" onClick={() => onAbrir(p)}>{nome}</button>
                      <span className="revisao-motivo">
                        {textoDoMotivo(p)}
                        {apoio && <span className="revisao-apoio"> · {apoio}</span>}
                      </span>
                    </span>
                    <button type="button" className="btn btn-ghost revisao-acao" onClick={() => onAgir(p)}>
                      {acaoDoPino(p)}
                    </button>
                  </li>
                );
              })}
            </ul>
            {lista.length > VISIVEIS_POR_GRUPO && (
              <button
                type="button"
                className="btn btn-ghost revisao-mais"
                aria-expanded={todos}
                onClick={() => setAbertos(prev => {
                  const n = new Set(prev);
                  if (n.has(tipo)) n.delete(tipo); else n.add(tipo);
                  return n;
                })}
              >
                {todos ? 'Mostrar menos' : `Mostrar todos · ${lista.length}`}
              </button>
            )}
          </div>
        );
      })}
      {semPino.length > 0 && (
        <p className="revisao-limpo">
          Sem pino: {semPino.map(t => PINOS[t].rotulo).join(', ')}.
        </p>
      )}
    </section>
  );
}
