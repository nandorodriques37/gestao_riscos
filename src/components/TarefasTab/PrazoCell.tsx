import { formatarData } from '../../lib/portfolioLabels';
import { diasDeAtraso } from '../../lib/taskRows';
import { rotuloVencimento } from '../../lib/filaRotulos';

interface PrazoCellProps {
  prazo: string | null;
  atrasada: boolean;
  /** Controle contínuo: a ausência de data é a regra, não uma falta. */
  rotina?: boolean;
  /** Dias até o prazo, quando vence em até 7 dias (sinal da fila). */
  venceEm?: number | null;
}

/**
 * Prazo e, quando vencido, o tamanho do atraso. Dizer só "atrasada" faz uma
 * ação de dois dias parecer igual a uma de três meses. Quando falta pouco, o
 * mesmo lugar diz quanto: "vence em 3 d".
 */
export function PrazoCell({ prazo, atrasada, rotina = false, venceEm = null }: PrazoCellProps) {
  if (rotina) {
    return <span className="prazo-vazio" title="Controle contínuo — sem prazo">contínuo</span>;
  }
  if (!prazo) return <span className="prazo-vazio">—</span>;

  const dias = atrasada ? diasDeAtraso(prazo) : 0;

  return (
    <span className="prazo-cell tabular" data-atrasada={atrasada}>
      {formatarData(prazo)}
      {atrasada && (
        <span className="prazo-atraso" title={`Vencido há ${dias} ${dias === 1 ? 'dia' : 'dias'}`}>
          +{dias}d
        </span>
      )}
      {!atrasada && venceEm != null && (
        <span className="badge tabular" data-badge="atencao" title="Prazo nos próximos 7 dias">
          {rotuloVencimento(venceEm)}
        </span>
      )}
    </span>
  );
}
