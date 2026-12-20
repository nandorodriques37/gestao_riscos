import type { RitmoKr } from '../../lib/planoKr';
import { BADGE_CONFIANCA, ROTULO_CONFIANCA, listarFaltas } from '../../lib/planoUi';
import { formatarPct } from '../../lib/portfolioLabels';

/**
 * A barra do KR: o preenchimento é o caminho andado (partida → meta) e o
 * traço é onde a trilha pedia que o número estivesse HOJE. A distância entre
 * os dois é o juízo — a cor só reforça, a pílula ao lado escreve.
 *
 * Sem régua ou sem leitura, a trilha é tracejada e vazia: nunca uma barra em
 * 0%, porque "ninguém mediu" não é "não andou".
 */
export function KrBarra({ ritmo }: { ritmo: RitmoKr }) {
  const { pct, esperado, confianca } = ritmo;
  const vazia = pct == null;
  const descricao = vazia
    ? (confianca === 'vaga' ? `Sem régua: falta ${listarFaltas(ritmo.faltam)}` : 'Sem leitura — não há onde marcar o ponto')
    : `${formatarPct(pct)} do caminho andado`
      + (esperado != null ? `; a trilha pedia ${formatarPct(esperado)} hoje` : '');
  return (
    <span
      className="kr-barra"
      data-confianca={confianca}
      data-vazia={vazia || undefined}
      role="img"
      aria-label={descricao}
      title={descricao}
    >
      {!vazia && <span className="kr-barra-fill" style={{ width: `${Math.max(pct * 100, 1.5)}%` }} />}
      {!vazia && esperado != null && (
        <span className="kr-barra-esperado" style={{ left: `${esperado * 100}%` }} />
      )}
    </span>
  );
}

/** O estado do KR em palavra, sempre — a cor nunca anda sozinha. */
export function PilulaConfianca({ ritmo }: { ritmo: Pick<RitmoKr, 'confianca'> }) {
  return (
    <span className="badge kr-pilula" data-badge={BADGE_CONFIANCA[ritmo.confianca]} data-confianca={ritmo.confianca}>
      {ROTULO_CONFIANCA[ritmo.confianca]}
    </span>
  );
}
