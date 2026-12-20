import { useId, useState } from 'react';
import { ATALHOS_PRAZO, ROTULO_ATALHO, dataDoAtalho } from '../../lib/prazoAtalhos';

/** Quem grava o prazo diz se deu certo: a célula só fecha quando o servidor aceita. */
/** `false` = o servidor recusou (o campo continua aberto). */
export type AoDefinirPrazo = (idx: number, prazo: string) => Promise<boolean>;

interface DefinirPrazoProps {
  idx: number;
  titulo: string;
  onPrazo: AoDefinirPrazo;
}

/**
 * Digitando, o Chrome entrega o ano aos pedaços (0002, 0020, 0202, 2026): só
 * grava quando a data já tem ano de verdade, senão a primeira tecla vira prazo.
 */
function dataCompleta(v: string): boolean {
  const m = /^(\d{4})-\d{2}-\d{2}$/.exec(v);
  return m != null && Number(m[1]) >= 2000;
}

/**
 * "definir prazo →" na célula vazia de uma tarefa aberta. Abre DENTRO da
 * própria célula — campo de data e os atalhos Hoje · Sexta · +7 dias —, sem
 * popover: a tabela rola, e um flutuante seria cortado pelo envelope dela.
 *
 * Grava na hora, como a fila e o dono: a linha só mostra a data depois que o
 * servidor aceita, e uma recusa vai para o aviso fixo da aba.
 */
export function DefinirPrazo({ idx, titulo, onPrazo }: DefinirPrazoProps) {
  const [aberto, setAberto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const campoId = useId();

  // Clique e tecla não sobem para a linha, que abriria o modal.
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();

  async function gravar(prazo: string) {
    if (!prazo || gravando) return;
    setGravando(true);
    let ok = false;
    try {
      ok = await onPrazo(idx, prazo);
    } finally {
      setGravando(false);
      // Recusada, o campo fica aberto com a data: dá para tentar de novo ali
      // mesmo, sem procurar a linha outra vez.
      if (ok) setAberto(false);
    }
  }

  if (!aberto) {
    return (
      <button
        type="button"
        className="definir-prazo"
        onClick={e => { parar(e); setAberto(true); }}
        onKeyDown={parar}
        aria-label={`Definir prazo de: ${titulo}`}
      >
        definir prazo →
      </button>
    );
  }

  return (
    <div
      className="definir-prazo-aberto"
      role="group"
      aria-label={`Prazo de: ${titulo}`}
      onClick={parar}
      onKeyDown={e => {
        parar(e);
        if (e.key === 'Escape') setAberto(false);
      }}
    >
      <label className="sr-only" htmlFor={campoId}>Prazo de {titulo}</label>
      <input
        id={campoId}
        type="date"
        className="definir-prazo-data"
        disabled={gravando}
        // Quem clicou "definir prazo" vai digitar ou escolher a data.
        autoFocus
        onChange={e => { if (dataCompleta(e.target.value)) void gravar(e.target.value); }}
      />
      <span className="definir-prazo-atalhos">
        {ATALHOS_PRAZO.map(a => (
          <button key={a} type="button" disabled={gravando} onClick={() => void gravar(dataDoAtalho(a))}>
            {ROTULO_ATALHO[a]}
          </button>
        ))}
        <button type="button" className="definir-prazo-cancelar" onClick={() => setAberto(false)} aria-label="Cancelar prazo">
          ×
        </button>
      </span>
    </div>
  );
}
