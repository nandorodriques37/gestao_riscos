import { useEffect, useId, useRef, useState } from 'react';
import { formatarData } from '../../lib/portfolioLabels';
import { ATALHOS_PRAZO, ROTULO_ATALHO, dataDoAtalho } from '../../lib/prazoAtalhos';

/** Quem grava o prazo diz se deu certo: a célula só fecha quando o servidor aceita. */
/** `false` = o servidor recusou (o campo continua aberto). */
/** `versao` só vai quando o prazo mudou com o campo aberto: o servidor responde 409. */
export type AoDefinirPrazo = (idx: number, prazo: string, versao?: number) => Promise<boolean>;

interface DefinirPrazoProps {
  idx: number;
  titulo: string;
  /** O prazo de hoje; nulo = ainda não tem. */
  prazo?: string | null;
  versao?: number;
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
 * O prazo da linha. Vazio, é "definir prazo →"; preenchido, é a própria data, que
 * se clica para mudar. Abre DENTRO da célula — campo de data e os atalhos Hoje ·
 * Sexta · +7 dias —, sem popover: o cartão da lista cortaria o que saísse dele.
 *
 * Grava na hora, como a fila e o dono, menos ao digitar sobre uma data que já
 * existe: ali toda tecla já é uma data inteira, e o primeiro dígito viraria prazo.
 * Por isso a mudança tem "Salvar" (ou Enter).
 */
export function DefinirPrazo({ idx, titulo, prazo = null, versao, onPrazo }: DefinirPrazoProps) {
  const [aberto, setAberto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [rascunho, setRascunho] = useState('');
  const campoId = useId();
  const gatilho = useRef<HTMLButtonElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const devolver = useRef(false);
  // O prazo e a versão de quando se começou a editar. A lista se relê sozinha: sem
  // isso, a data que outra pessoa gravou no meio seria desfeita sem aviso.
  const abertura = useRef({ prazo, versao });
  const atual = useRef({ prazo, versao });
  useEffect(() => { atual.current = { prazo, versao }; });

  // Fechar tira o campo da tela com o foco dentro: ele volta para quem abriu.
  useEffect(() => {
    if (aberto || !devolver.current) return;
    devolver.current = false;
    gatilho.current?.focus();
  }, [aberto]);

  // Recusada, o campo desabilitado perdeu o foco: volta a ele, para tentar de novo.
  const gravava = useRef(false);
  useEffect(() => {
    if (gravava.current && !gravando && aberto) campo.current?.focus();
    gravava.current = gravando;
  }, [gravando, aberto]);

  // Clique e tecla não sobem para a linha, que abriria o modal.
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();

  function abrir() {
    abertura.current = { prazo, versao };
    setRascunho(prazo ?? '');
    setAberto(true);
  }

  function fechar() {
    devolver.current = true;
    setAberto(false);
  }

  async function gravar(data: string) {
    if (!dataCompleta(data) || gravando) return;
    const base = abertura.current;
    if (data === base.prazo) { fechar(); return; }
    setGravando(true);
    let ok = false;
    try {
      ok = await (prazo === base.prazo ? onPrazo(idx, data) : onPrazo(idx, data, base.versao));
    } finally {
      setGravando(false);
      // Recusada, o campo fica aberto com a data: dá para tentar de novo ali
      // mesmo, sem procurar a linha outra vez.
      if (ok) fechar();
      // Avisada do conflito, a próxima tentativa já parte do que está na tela.
      else abertura.current = atual.current;
    }
  }

  if (!aberto) {
    return (
      <button
        ref={gatilho}
        type="button"
        className="definir-prazo"
        data-com-prazo={prazo ? true : undefined}
        onClick={e => { parar(e); abrir(); }}
        onKeyDown={parar}
        aria-label={prazo ? `Mudar prazo de: ${titulo}, hoje ${formatarData(prazo)}` : `Definir prazo de: ${titulo}`}
        title={prazo ? 'Mudar o prazo' : undefined}
      >
        {prazo ? <span className="tabular">{formatarData(prazo)}</span> : 'definir prazo →'}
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
        if (e.key === 'Escape') fechar();
      }}
    >
      <label className="sr-only" htmlFor={campoId}>Prazo de {titulo}</label>
      <input
        ref={campo}
        id={campoId}
        type="date"
        className="definir-prazo-data"
        value={rascunho}
        disabled={gravando}
        // Quem clicou no prazo vai digitar ou escolher a data.
        autoFocus
        onChange={e => {
          setRascunho(e.target.value);
          if (!prazo) void gravar(e.target.value);
        }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void gravar(rascunho); } }}
      />
      <span className="definir-prazo-atalhos">
        {prazo && (
          <button type="button" className="definir-prazo-salvar" disabled={gravando || !dataCompleta(rascunho)} onClick={() => void gravar(rascunho)}>
            Salvar
          </button>
        )}
        {ATALHOS_PRAZO.map(a => (
          <button key={a} type="button" disabled={gravando} onClick={() => void gravar(dataDoAtalho(a))}>
            {ROTULO_ATALHO[a]}
          </button>
        ))}
        <button type="button" className="definir-prazo-cancelar" onClick={fechar} aria-label="Cancelar prazo">
          ×
        </button>
      </span>
    </div>
  );
}
