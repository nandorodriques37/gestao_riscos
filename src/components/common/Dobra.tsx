import { useId, useState, type ReactNode } from 'react';
import { FaixaGrupo, type CorFaixa } from './FaixaGrupo';

/**
 * Seção que nasce recolhida: a mesma faixa dos grupos de Tarefas (o botão do
 * nome se estica sobre ela), com o resumo escrito à direita para dizer o que há
 * dentro sem abrir. O conteúdo só monta aberto — o histórico, por exemplo, nem
 * é pedido ao servidor enquanto ninguém o quer ler.
 */
export function Dobra({ titulo, contagem, resumo, cor = 'petroleo', children }: {
  titulo: string;
  contagem?: ReactNode;
  resumo?: ReactNode;
  cor?: CorFaixa;
  children: ReactNode;
}) {
  const [aberta, setAberta] = useState(false);
  const id = useId();
  return (
    <section className="dobra" data-aberta={aberta || undefined}>
      <FaixaGrupo
        como="h2"
        className="grupo-faixa"
        cor={cor}
        titulo={(
          <button
            type="button" className="grupo-toggle"
            aria-expanded={aberta} aria-controls={aberta ? id : undefined}
            onClick={() => setAberta(v => !v)}
          >
            <span className="grupo-seta" aria-hidden="true">{aberta ? '▾' : '▸'}</span>
            {titulo}
          </button>
        )}
        contagem={contagem}
        direita={resumo && <span className="dobra-resumo">{resumo}</span>}
      />
      {aberta && <div className="dobra-corpo" id={id}>{children}</div>}
    </section>
  );
}
