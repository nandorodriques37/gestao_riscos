import type { EnrichedTaskRow } from '../../lib/taskRows';
import { checkinVencido } from '../../lib/checkinPrazo';
import { hojeISO } from '../../lib/portfolioMetrics';
import { plural } from '../../lib/portfolioLabels';
import { Insight } from '../common/Insight';

interface FaixaCheckinProps {
  /** `pendentesDoCheckin`: as atrasadas da pessoa e as sem prazo do Agora e do Próximo. */
  pendentes: readonly EnrichedTaskRow[];
  /** Dia do último check-in dela neste navegador. */
  ultimo: string | null;
  /** Nome curto, quando o check-in é com outra pessoa. */
  com?: string | null;
  hoje?: string;
  onAbrir: () => void;
}

/**
 * A faixa da Semana. O check-in é semanal: passados 7 dias ela pede de novo;
 * antes disso diz quando foi e o que sobrou, sem fingir que ninguém o fez.
 */
export function FaixaCheckin({ pendentes, ultimo, com = null, hoje = hojeISO(), onAbrir }: FaixaCheckinProps) {
  if (pendentes.length === 0) return null;
  const atrasadas = pendentes.filter(r => r.atrasada).length;
  const semPrazo = pendentes.length - atrasadas;
  // A Semana conta também as sem prazo do Depois: a frase diz de quais fala.
  const comQuem = com && <> com {com}</>;
  const oQue = atrasadas === 0
    ? <><b>{plural(semPrazo, 'tarefa sem prazo', 'tarefas sem prazo')}</b> fora do Depois</>
    : (
      <>
        <b>{plural(atrasadas, 'tarefa atrasada', 'tarefas atrasadas')}</b>
        {semPrazo > 0 && <> e <b>{semPrazo} sem prazo</b> fora do Depois</>}
      </>
    );

  if (ultimo && !checkinVencido(ultimo, hoje)) {
    const dias = Math.round((Date.parse(hoje) - Date.parse(ultimo)) / 86_400_000);
    const quando = dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
    return (
      <Insight acao={{ rotulo: 'Refazer o check-in', onClick: onAbrir }}>
        volte ao check-in{comQuem} feito {quando}: {pendentes.length === 1 ? 'sobrou' : 'sobraram'} {oQue}.
      </Insight>
    );
  }
  return (
    <Insight acao={{ rotulo: 'Fazer o check-in', onClick: onAbrir }}>
      faça o check-in{comQuem} de {oQue}.
    </Insight>
  );
}
