import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { PessoaDaSemana } from '../../lib/minhaSemana';
import { andarNoMenu, itensDoMenu } from '../common/teclasDeMenu';

interface SeletorPessoaProps {
  /** Quem usa o app primeiro (é o "Eu"), depois quem tem mais a decidir. */
  pessoas: readonly PessoaDaSemana[];
  autorId: string;
  valor: string;
  onMudar: (id: string) => void;
}

/**
 * De quem é a semana na tela. As setas levam à próxima pessoa da lista, que é o
 * que a rodada de 1:1 pede; o menu mostra a fila inteira e o que há com cada uma.
 * Nas pontas a seta trava: dando a volta, ninguém saberia que a rodada acabou.
 */
export function SeletorPessoa({ pessoas, autorId, valor, onMudar }: SeletorPessoaProps) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const escolhida = painel.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    (escolhida ?? itensDoMenu(painel.current)[0])?.focus();
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  // No celular a barra inferior é fixa: sem o teto, cobria as últimas pessoas.
  useLayoutEffect(() => {
    const p = painel.current;
    if (!aberto || !p) return;
    const barra = document.querySelector('.nav-bottom')?.getBoundingClientRect().top;
    const sobra = (barra || window.innerHeight) - p.getBoundingClientRect().top - 8;
    p.style.maxHeight = `${Math.min(420, Math.max(140, sobra))}px`;
  }, [aberto]);

  function fechar() {
    setAberto(false);
    gatilho.current?.focus();
  }

  function aoTeclar(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
    if (e.key === 'Tab') { setAberto(false); return; }
    andarNoMenu(e, painel.current);
  }

  const nomeDe = (p: PessoaDaSemana) => (p.id === autorId ? 'Eu' : p.nome);
  const lugar = pessoas.findIndex(p => p.id === valor);
  const atual = pessoas[lugar];
  const seta = (destino: PessoaDaSemana | undefined, glifo: string, rotulo: string) => (
    // `aria-disabled` e não `disabled`: na ponta o foco sumiria do teclado.
    <button
      type="button" className="btn btn-ghost semana-seta"
      aria-disabled={!destino || undefined}
      aria-label={destino ? `${rotulo}: ${nomeDe(destino)}` : `${rotulo}: não há`}
      title={destino && nomeDe(destino)}
      onClick={() => { if (destino) { setAberto(false); onMudar(destino.id); } }}
    >
      {glifo}
    </button>
  );

  return (
    <div className="semana-de" role="group" aria-label="De quem é a semana" ref={caixa}>
      {seta(pessoas[lugar - 1], '‹', 'Pessoa anterior')}
      <button
        ref={gatilho} type="button" className="btn btn-ghost semana-pessoa"
        aria-haspopup="menu" aria-expanded={aberto}
        aria-label={`Semana de: ${atual ? nomeDe(atual) : ''}`} title={atual?.nome}
        onClick={() => setAberto(v => !v)}
      >
        <span>{atual && nomeDe(atual)}</span>
        <span className="seta-menu" aria-hidden="true" />
      </button>
      {seta(pessoas[lugar + 1], '›', 'Próxima pessoa')}
      {/* O foco fica na seta, que já diz a pessoa SEGUINTE: isto diz a da tela. */}
      <span className="sr-only" role="status">{atual && (atual.id === autorId ? 'Sua semana' : `Semana de ${atual.nome}`)}</span>
      {aberto && (
        <div className="menu-acoes-painel" role="menu" aria-label="De quem é a semana" ref={painel} onKeyDown={aoTeclar}>
          {pessoas.map(p => (
            <button
              key={p.id} type="button" role="menuitemradio" aria-checked={p.id === valor}
              className="move-menu-item" onClick={() => { fechar(); onMudar(p.id); }}
            >
              <span>{nomeDe(p)}</span>{' '}
              <small className="tabular" data-alerta={p.alerta || undefined}>{p.situacao}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
