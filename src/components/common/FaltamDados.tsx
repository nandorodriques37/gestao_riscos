import { useState, type ReactNode } from 'react';

/**
 * Painel "Faltam dados": os campos em branco que IMPEDEM a medição, cada linha
 * levando a quem preenche. Substitui o `Kpi vazio` e os blocos soltos de "sem
 * valor — o total é piso": dado faltante nunca vira zero, vira esta lista.
 *
 * Âmbar-claro, não laranja — é pendência de cadastro, não alarme. Cada linha
 * mostra `preenchidos/total` (algarismos tabulares) e uma seta; o texto da
 * linha é o campo, e a linha toda é o botão.
 *
 * Tem duas formas: o quadro, ao lado do que ele explica (Painel), e a `linha`,
 * no pé das listas, com os campos lado a lado. No celular as duas viram "Faltam
 * dados em N campos ▾": pendência não empurra a lista para fora da tela.
 */
export interface ItemFaltaDado {
  /** O campo: "Data nos marcos", "Valor de impacto". */
  rotulo: string;
  /** Quantos já têm o campo. */
  feitos: number;
  total: number;
  /** Quem preenche: leva à aba com o recorte. Sem ele, a linha é só leitura. */
  onAbrir?: () => void;
}

interface FaltamDadosProps {
  itens: ItemFaltaDado[];
  titulo?: string;
  /** Uma frase sobre o que o painel não consegue medir sem estes campos. */
  apoio?: ReactNode;
  /** Uma linha só, no pé da tela, com os campos lado a lado. */
  linha?: boolean;
  /** O quadro que, no celular, nasce dobrado (a `linha` já nasce). */
  dobraNoCelular?: boolean;
}

const APOIO_PADRAO = 'Sem estes campos, parte da tela não consegue medir.';

export function FaltamDados({ itens, titulo = 'Faltam dados', apoio, linha, dobraNoCelular }: FaltamDadosProps) {
  const [aberto, setAberto] = useState(false);
  const dobra = linha || dobraNoCelular;
  // Linha completa não falta nada: sai. Sem linha nenhuma, o painel inteiro some
  // — "tudo preenchido" não precisa de cartão.
  const pendentes = itens.filter(i => i.feitos < i.total);
  if (pendentes.length === 0) return null;
  return (
    <aside
      className="faltam-dados" aria-label={titulo}
      data-linha={linha || undefined} data-dobra={dobra || undefined} data-aberto={aberto || undefined}
    >
      <h2 className="faltam-dados-titulo">{titulo}</h2>
      {/* Só no celular (primitives.css): lá ele faz as vezes do título. */}
      {dobra && (
        <button type="button" className="faltam-dados-dobra" aria-expanded={aberto} onClick={() => setAberto(v => !v)}>
          {titulo} em {pendentes.length} {pendentes.length === 1 ? 'campo' : 'campos'}
          <span className="seta-menu" aria-hidden="true" />
        </button>
      )}
      <p className="faltam-dados-apoio">
        {apoio ?? `${APOIO_PADRAO}${pendentes.some(i => i.onAbrir) ? ' Cada linha leva a quem preenche.' : ''}`}
      </p>
      <ul className="faltam-dados-lista">
        {pendentes.map(i => {
          const conteudo = (
            <>
              <span>{i.rotulo}</span>
              <span className="faltam-dados-n tabular">
                {i.feitos}/{i.total}
                {i.onAbrir && <span className="faltam-dados-seta" aria-hidden="true"> →</span>}
              </span>
            </>
          );
          return (
            <li key={i.rotulo}>
              {i.onAbrir ? (
                <button type="button" className="faltam-dados-linha" onClick={i.onAbrir}>
                  {conteudo}
                </button>
              ) : (
                <div className="faltam-dados-linha">{conteudo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
