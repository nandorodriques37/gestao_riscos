import { formatarData } from '../../lib/portfolioLabels';
import { diasDeAtraso } from '../../lib/taskRows';
import { rotuloAtraso, rotuloVencimento } from '../../lib/filaRotulos';

interface PrazoCellProps {
  prazo: string | null;
  atrasada: boolean;
  /** Controle contínuo: a ausência de data é a regra, não uma falta. */
  rotina?: boolean;
  encerrada?: boolean;
  /** Dias até o prazo, quando vence em até 7 dias (sinal da fila). */
  venceEm?: number | null;
}

/**
 * Prazo e, quando vencido, o tamanho do atraso. Dizer só "atrasada" faz uma
 * ação de dois dias parecer igual a uma de três meses. Quando falta pouco, o
 * mesmo lugar diz quanto: "vence em 3 d". Sem data, a aberta pede uma.
 */
export function PrazoCell({ prazo, atrasada, rotina = false, encerrada = false, venceEm = null }: PrazoCellProps) {
  if (rotina) {
    return <span className="prazo-vazio" title="Controle contínuo — sem prazo">contínuo</span>;
  }
  if (!prazo) return encerrada ? <span className="prazo-vazio">—</span> : <span className="prazo-definir">definir</span>;

  return (
    <span className="prazo-cell tabular" data-atrasada={atrasada}>
      {formatarData(prazo)}
      {atrasada && <small data-alerta="true">{rotuloAtraso(diasDeAtraso(prazo))}</small>}
      {!atrasada && venceEm != null && <small>{rotuloVencimento(venceEm)}</small>}
    </span>
  );
}
