import { useState } from 'react';
import type { CamadaCadeia } from '../../lib/portfolioMetrics';
import { CONFIANCAS_KR, type ConfiancaKr } from '../../lib/planoKr';
import { REGRA_CONFIANCA, ROTULO_CONFIANCA } from '../../lib/planoUi';
import { Composicao } from '../common/Composicao';

export interface NumeroDoPlano {
  camada: CamadaCadeia;
  n: number;
  /** O que o número conta: "objetivos", "iniciativas abertas". */
  rotulo: string;
  /** O que falta nele, ou que está completo: "2 sem KR", "todos com KR". */
  apoio: string;
  /** Com ela o apoio vira o botão que abre quem falta. */
  onAbrir?: () => void;
  title?: string;
}

interface ResumoPlanoProps {
  confianca: Record<ConfiancaKr, number>;
  numeros: NumeroDoPlano[];
}

/**
 * O plano inteiro numa faixa só: a confiança dos KRs e os três números da
 * cadeia, cada um com o que falta nele. É do plano, não da lista: um recorte
 * filtra os objetivos abaixo e não muda a base daqui.
 */
export function ResumoPlano({ confianca, numeros }: ResumoPlanoProps) {
  const [regraAberta, setRegraAberta] = useState(false);
  const totalKrs = CONFIANCAS_KR.reduce((soma, c) => soma + confianca[c], 0);

  return (
    <section className="card plano-resumo" aria-labelledby="plano-confianca-titulo">
      <div className="plano-confianca">
        <div className="plano-resumo-topo">
          <h2 className="objetivo-rotulo" id="plano-confianca-titulo">
            Confiança {totalKrs === 1 ? 'do KR' : `dos ${totalKrs} KRs`}
          </h2>
          <button
            type="button" className="plano-regra"
            aria-expanded={regraAberta} aria-controls="plano-regra-texto"
            onClick={() => setRegraAberta(v => !v)}
          >
            Como se calcula
            <span className="seta-menu" aria-hidden="true" />
          </button>
        </div>
        <Composicao
          compacta
          fatias={CONFIANCAS_KR.map(c => ({
            chave: c, serie: `conf_${c}`, label: ROTULO_CONFIANCA[c], valor: confianca[c],
          }))}
          vazio="Nenhum objetivo ativo tem KR ainda. Defina o primeiro na lista abaixo."
        />
      </div>

      <dl className="plano-numeros">
        {numeros.map(x => (
          <div key={x.camada} data-camada={x.camada} title={x.title}>
            <dt>{x.rotulo}</dt>
            <dd className="plano-numero">{x.n}</dd>
            <dd>
              {x.onAbrir ? <button type="button" className="link-ini" onClick={x.onAbrir}>{x.apoio}</button> : x.apoio}
            </dd>
          </div>
        ))}
      </dl>

      {regraAberta && <p className="plano-regra-texto" id="plano-regra-texto">{REGRA_CONFIANCA}</p>}
    </section>
  );
}
