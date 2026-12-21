import type { Tab } from '../../types';
import type { CamadaCadeia, ChaveLacuna, FluxoDaCadeia, PontaSolta } from '../../lib/portfolioMetrics';
import { onActivateKey } from '../../lib/a11y';

/**
 * A cadeia como fluxo: quatro colunas, faixas proporcionais entre vizinhas e,
 * em coral, o que está solto em cada ponta. É a peça de assinatura do Painel
 * — a fileira anterior de quatro contadores prometia relação e entregava
 * contagem.
 *
 * SVG inline, sem lib, como os donuts e a matriz. Este componente não calcula
 * nada: recebe `fluxoDaCadeia` pronto e desenha. Os números das pontas soltas
 * são os mesmos da lista de atenção logo abaixo, e clicar numa ponta abre o
 * mesmo recorte que o botão dela — dois caminhos para o mesmo buraco, com a
 * mesma conta.
 *
 * A altura de cada coluna cresce com a RAIZ QUADRADA do total, não com o
 * total. Três objetivos e sessenta tarefas na mesma tela é a forma normal
 * deste domínio, não uma exceção; em escala linear os objetivos viravam um
 * fio de 10px e nada à esquerda se lia. As partes DENTRO de uma coluna (o que
 * está ligado, o que está solto) continuam proporcionais entre si, e todo
 * número está escrito — a altura sugere, o número afirma.
 *
 * Regras do dataviz do projeto: vão de superfície entre preenchimentos
 * vizinhos, legenda sempre presente, identidade nunca por cor sozinha (todo
 * número está escrito), e uma alternativa textual para o leitor de tela.
 * Abaixo de 760px este desenho some e a fileira de elos volta: quatro colunas
 * com rótulo não cabem em 360px.
 */

const LARG = 1000;
const ALT = 308;
const TOPO = 60;
const ALTURA = 210;
const LARG_NO = 16;
const COMP_SOLTO = 44;
/** O rótulo começa depois da ponta do toco: em cima, metade caía no laranja e metade no branco. */
const RECUO_ROTULO = COMP_SOLTO + 6;
/** O número da faixa pousa perto da coluna de chegada, que é a que ele conta. */
const T_NUMERO = 0.8;
/** Medidas do rótulo na maior letra (20 de corpo, em `portfolio.css`): é por elas que dois rótulos não se encostam. */
const ALTURA_ROTULO = 22;
const LARGURA_LETRA = 10;
const X = [40, 340, 640, 1000 - 40 - LARG_NO] as const;

const ROTULO: Record<CamadaCadeia, string> = {
  objetivo: 'Objetivos', iniciativa: 'Iniciativas', risco: 'Riscos', trabalho: 'Tarefas e ações',
};
const DESTINO: Record<CamadaCadeia, Tab> = {
  objetivo: 'objetivos', iniciativa: 'iniciativas', risco: 'registro', trabalho: 'tarefas',
};
const NOME_SOLTO: Record<ChaveLacuna, string> = {
  objetivo_sem_iniciativa: 'sem iniciativa',
  iniciativa_sem_objetivo: 'sem objetivo',
  iniciativa_sem_marco: 'sem marco',
  iniciativa_parada: 'paradas',
  risco_sem_tratamento: 'sem tratamento',
  risco_sem_objetivo: 'sem objetivo',
  trabalho_sem_dono: 'sem dono',
  trabalho_atrasado: 'atrasadas',
};
/** Nome da ponta solta que não é lacuna — depende da camada, não da chave. */
const NOME_LIVRE: Record<CamadaCadeia, string> = {
  objetivo: 'sem iniciativa', iniciativa: 'sem risco coberto', risco: 'sem trabalho', trabalho: 'livres',
};

interface SankeyCadeiaProps {
  fluxo: FluxoDaCadeia;
  onIrPara: (tab: Tab) => void;
  onAbrirLacuna: (chave: ChaveLacuna) => void;
}

interface NoPosicionado { camada: CamadaCadeia; total: number; x: number; y: number; h: number }

type Sentido = 1 | -1;
interface Ponta { chave: ChaveLacuna | null; n: number; nome: string; camada: CamadaCadeia; x: number; y: number; h: number; sentido: Sentido }
interface Rotulo { y: number; de: number; ate: number }

function faixa(x1: number, a1: number, b1: number, x2: number, a2: number, b2: number): string {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${a1} C ${mx} ${a1}, ${mx} ${a2}, ${x2} ${a2} L ${x2} ${b2} C ${mx} ${b2}, ${mx} ${b1}, ${x1} ${b1} Z`;
}

/** Ponto da curva da faixa em `t`: os controles ficam no meio do vão, como em `faixa`. */
function naCurva(t: number, x1: number, y1: number, x2: number, y2: number): { x: number; y: number } {
  const u = 1 - t;
  const [a, b, c, d] = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
  return { x: a * x1 + (b + c) * ((x1 + x2) / 2) + d * x2, y: (a + b) * y1 + (c + d) * y2 };
}

/** Toco que sai (ou chega) afunilando: o elo que não continua. */
function toco(x: number, a: number, b: number, sentido: Sentido): string {
  const xf = x + sentido * COMP_SOLTO;
  const recuo = (b - a) * 0.3;
  return `M ${x} ${a} L ${xf} ${a + recuo} L ${xf} ${b - recuo} L ${x} ${b} Z`;
}

const fracao = (no: NoPosicionado, n: number) => (no.total === 0 ? 0 : no.h * (n / no.total));

/** As pontas soltas de um lado, empilhadas abaixo da faixa, cada uma com a própria altura. */
function pontasDoLado(soltos: PontaSolta[], no: NoPosicionado, banda: number, sentido: Sentido): Ponta[] {
  let y = no.y + banda;
  return soltos.filter(s => s.n > 0).map(s => {
    const h = Math.max(6, fracao(no, s.n));
    const ponta: Ponta = {
      chave: s.chave, n: s.n, nome: s.chave ? NOME_SOLTO[s.chave] : NOME_LIVRE[no.camada], camada: no.camada,
      x: sentido === 1 ? no.x + LARG_NO : no.x, y, h, sentido,
    };
    y += h;
    return ponta;
  });
}

const rotuloDaPonta = (p: Ponta): Rotulo => {
  const x = p.x + p.sentido * RECUO_ROTULO;
  const fim = x + p.sentido * `${p.n} ${p.nome}`.length * LARGURA_LETRA;
  return { y: p.y + p.h / 2, de: Math.min(x, fim), ate: Math.max(x, fim) };
};

/** Desce o rótulo que cairia em cima de outro do mesmo vão. Coluna baixa junta tudo na mesma altura. */
function semEncostar(rotulos: Rotulo[]): number[] {
  const ys = rotulos.map(r => r.y);
  const ordem = rotulos.map((_, i) => i).sort((a, b) => rotulos[a].y - rotulos[b].y);
  ordem.forEach((i, k) => ordem.slice(0, k).forEach(j => {
    const noMesmoTrecho = rotulos[i].de < rotulos[j].ate && rotulos[j].de < rotulos[i].ate;
    if (noMesmoTrecho) ys[i] = Math.max(ys[i], ys[j] + ALTURA_ROTULO);
  }));
  return ys;
}

export function SankeyCadeia({ fluxo, onIrPara, onAbrirLacuna }: SankeyCadeiaProps) {
  const maxRaiz = Math.max(1, ...fluxo.nos.map(n => Math.sqrt(n.total)));
  const nos: NoPosicionado[] = fluxo.nos.map((no, k) => {
    const h = no.total === 0 ? 0 : Math.max(14, (Math.sqrt(no.total) / maxRaiz) * ALTURA);
    return { ...no, x: X[k], y: TOPO + (ALTURA - h) / 2, h };
  });

  const resumo = fluxo.elos.map(e => {
    const partes = [`${e.ligados} ${ROTULO[e.para].toLowerCase()} ligadas a ${ROTULO[e.de].toLowerCase()}`];
    e.soltosDe.filter(s => s.n > 0).forEach(s => partes.push(`${s.n} ${ROTULO[e.de].toLowerCase()} ${s.chave ? NOME_SOLTO[s.chave] : NOME_LIVRE[e.de]}`));
    e.soltosPara.filter(s => s.n > 0).forEach(s => partes.push(`${s.n} ${ROTULO[e.para].toLowerCase()} ${s.chave ? NOME_SOLTO[s.chave] : NOME_LIVRE[e.para]}`));
    return partes.join(' · ');
  });

  return (
    <div className="cadeia-sankey">
      <svg
        className="sankey"
        viewBox={`0 0 ${LARG} ${ALT}`}
        role="img"
        aria-label={`Fluxo da cadeia. ${resumo.join('. ')}.`}
      >
        {fluxo.elos.map((e, k) => {
          const A = nos[k];
          const B = nos[k + 1];
          const soltosDeN = e.soltosDe.reduce((s, x) => s + x.n, 0);
          const ligadosDe = Math.max(0, A.total - soltosDeN);
          const bandaA = fracao(A, ligadosDe);
          const bandaB = fracao(B, e.ligados);
          const xA = A.x + LARG_NO;
          const xB = B.x;
          const temFaixa = e.ligados > 0 && ligadosDe > 0;

          const pontas = [...pontasDoLado(e.soltosDe, A, bandaA, 1), ...pontasDoLado(e.soltosPara, B, bandaB, -1)];
          const numero = naCurva(T_NUMERO, xA, A.y + bandaA / 2, xB, B.y + bandaB / 2);
          const meiaLargura = String(e.ligados).length * LARGURA_LETRA / 2;
          const rotulos = pontas.map(rotuloDaPonta);
          if (temFaixa) rotulos.push({ y: numero.y, de: numero.x - meiaLargura, ate: numero.x + meiaLargura });
          const ys = semEncostar(rotulos);

          return (
            <g key={k}>
              {temFaixa && (
                <>
                  <path className="sankey-faixa" data-camada={e.para} d={faixa(xA, A.y, A.y + bandaA, xB, B.y, B.y + bandaB)}>
                    <title>{`${e.ligados} ${ROTULO[e.para].toLowerCase()} ligadas a ${ROTULO[e.de].toLowerCase()}`}</title>
                  </path>
                  <text className="sankey-n" x={numero.x} y={ys[pontas.length] + 4} textAnchor="middle">{e.ligados}</text>
                </>
              )}
              {pontas.map((p, i) => {
                const { chave } = p;
                const abrir = chave ? () => onAbrirLacuna(chave) : undefined;
                const frase = `${p.n} ${ROTULO[p.camada].toLowerCase()} ${p.nome}`;
                return (
                  <g
                    key={`${p.sentido}-${chave ?? 'livre'}`}
                    className="sankey-solto"
                    data-tipo={chave ? 'lacuna' : 'livre'}
                    role={abrir ? 'button' : undefined}
                    tabIndex={abrir ? 0 : undefined}
                    aria-label={abrir ? `${frase} — abrir` : undefined}
                    onClick={abrir}
                    onKeyDown={abrir ? onActivateKey(abrir) : undefined}
                  >
                    <title>{frase}</title>
                    <path d={toco(p.x, p.y, p.y + p.h, p.sentido)} />
                    <text className="sankey-solto-n" x={p.x + p.sentido * RECUO_ROTULO} y={ys[i] + 4} textAnchor={p.sentido === 1 ? 'start' : 'end'}>
                      {p.n} <tspan className="sankey-solto-nome">{p.nome}</tspan>
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {nos.map((no, k) => {
          const ancora = k === 0 ? 'start' : k === nos.length - 1 ? 'end' : 'middle';
          const xTexto = k === 0 ? no.x : k === nos.length - 1 ? no.x + LARG_NO : no.x + LARG_NO / 2;
          return (
            <g
              key={no.camada}
              className="sankey-no"
              data-camada={no.camada}
              role="button"
              tabIndex={0}
              aria-label={`${ROTULO[no.camada]}: ${no.total}. Abrir a seção.`}
              onClick={() => onIrPara(DESTINO[no.camada])}
              onKeyDown={onActivateKey(() => onIrPara(DESTINO[no.camada]))}
            >
              <title>{`${ROTULO[no.camada]} · ${no.total}`}</title>
              <rect x={no.x} y={no.y} width={LARG_NO} height={Math.max(no.h, 2)} rx={2} />
              <text className="sankey-rotulo" x={xTexto} y={TOPO - 37} textAnchor={ancora}>{ROTULO[no.camada]}</text>
              <text className="sankey-total" x={xTexto} y={TOPO - 11} textAnchor={ancora}>{no.total}</text>
            </g>
          );
        })}
      </svg>

      <ul className="sankey-legenda" aria-hidden="true">
        <li><span className="sankey-swatch" data-tipo="faixa" /> ligados à camada anterior</li>
        <li><span className="sankey-swatch" data-tipo="lacuna" /> elo partido — clique abre quem resolve</li>
        <li><span className="sankey-swatch" data-tipo="livre" /> solto por natureza (tarefa livre, iniciativa de oportunidade)</li>
      </ul>
    </div>
  );
}
