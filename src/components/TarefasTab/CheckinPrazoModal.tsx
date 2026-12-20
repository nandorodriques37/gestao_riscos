import { useState } from 'react';
import { ModalShell } from '../common/ModalShell';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { formatarData, plural } from '../../lib/portfolioLabels';
import { ROTULO_FILA } from '../../lib/filaRotulos';
import { prazoEmSemanas, situacaoDoPrazo } from '../../lib/checkinPrazo';

type Saida = 'concluida' | 'replanejada' | 'passada' | 'mantida';

interface CheckinPrazoModalProps {
  pessoa: string;
  /** Congeladas ao abrir: o polling não pode trocar a tarefa da vez no meio. */
  linhas: EnrichedTaskRow[];
  /** Pessoas para "Passar para", já sem quem conduz. */
  pessoas: readonly { id: string; nome: string }[];
  onConcluir: (id: string) => Promise<boolean>;
  onReplanejar: (id: string, prazo: string) => Promise<boolean>;
  onPassar: (id: string, donoId: string) => Promise<boolean>;
  /** A mensagem do servidor (a mais recente) quando uma gravação é recusada. */
  erroDoServidor: string | null;
  onTerminar: () => void;
  onClose: () => void;
}

const ROTULO_SAIDA: Record<Saida, [string, string]> = {
  concluida: ['concluída', 'concluídas'],
  replanejada: ['replanejada', 'replanejadas'],
  passada: ['passada adiante', 'passadas adiante'],
  mantida: ['mantida', 'mantidas'],
};

/**
 * Uma tarefa por vez, quatro saídas. A recusa do servidor (Agora cheio de
 * quem recebe, conflito) fica na tarefa da vez, com a mensagem dele: pular
 * para a próxima esconderia a que não gravou.
 */
export function CheckinPrazoModal({
  pessoa, linhas, pessoas, onConcluir, onReplanejar, onPassar, erroDoServidor, onTerminar, onClose,
}: CheckinPrazoModalProps) {
  const [i, setI] = useState(0);
  const [saidas, setSaidas] = useState<Saida[]>([]);
  const [para, setPara] = useState('');
  const [gravando, setGravando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const erro = falhou ? (erroDoServidor ?? 'Não gravou. Tente de novo ou escolha outra saída.') : null;

  const fim = i >= linhas.length;
  const row = fim ? null : linhas[i];

  function avancar(saida: Saida) {
    setSaidas(prev => [...prev, saida]);
    setPara('');
    setFalhou(false);
    if (i + 1 >= linhas.length) onTerminar();
    setI(i + 1);
  }

  async function aplicar(saida: Saida, gravar: () => Promise<boolean>) {
    if (gravando) return;
    setGravando(true);
    setFalhou(false);
    const ok = await gravar();
    setGravando(false);
    if (ok) avancar(saida);
    else setFalhou(true);
  }

  const umaSemana = prazoEmSemanas(1);
  const duasSemanas = prazoEmSemanas(2);

  if (fim) {
    const contagem = (Object.keys(ROTULO_SAIDA) as Saida[])
      .map(s => [s, saidas.filter(x => x === s).length] as const)
      .filter(([, n]) => n > 0)
      .map(([s, n]) => plural(n, ROTULO_SAIDA[s][0], ROTULO_SAIDA[s][1]));
    return (
      <ModalShell
        titulo={`Check-in de ${pessoa}`}
        subtitulo="Feito."
        onClose={onClose}
        compacto
        rodape={(
          <div className="modal-footer-actions">
            <button type="button" className="btn modal-btn-save" onClick={onClose}>Fechar</button>
          </div>
        )}
      >
        <p className="checkin-resumo">
          {saidas.length === 0 ? 'Nada pedia decisão.' : `${contagem.join(', ')}.`}
        </p>
      </ModalShell>
    );
  }

  const t = row!.task;
  return (
    <ModalShell
      titulo={`Check-in de ${pessoa}`}
      subtitulo={`Atrasadas e sem prazo, uma por vez. ${i + 1} de ${linhas.length}.`}
      onClose={onClose}
      busy={gravando}
      error={erro}
      rodape={(
        <div className="modal-footer-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Parar aqui</button>
          <button type="button" className="btn btn-ghost" disabled={gravando} onClick={() => avancar('mantida')}>
            Manter como está
          </button>
        </div>
      )}
    >
      <div className="checkin-tarefa" aria-live="polite">
        <p className="checkin-titulo">{t.tarefa || '(sem título)'}</p>
        <p className="checkin-meta">
          <span className="badge" data-badge={row!.atrasada ? 'risco' : 'atencao'}>{situacaoDoPrazo(row!)}</span>
          {t.prazo && <span className="tabular">prazo {formatarData(t.prazo)}</span>}
          <span>{ROTULO_FILA[row!.fila]}</span>
          {row!.vinculo && <span>mitiga “{row!.vinculo.risco || 'risco'}”</span>}
        </p>
      </div>

      <div className="checkin-acoes">
        <button
          type="button" className="btn modal-btn-save" disabled={gravando}
          onClick={() => void aplicar('concluida', () => onConcluir(t.id))}
        >
          Concluir
        </button>
        <button
          type="button" className="btn btn-ghost" disabled={gravando}
          onClick={() => void aplicar('replanejada', () => onReplanejar(t.id, umaSemana))}
        >
          +1 semana <span className="tabular checkin-data">{formatarData(umaSemana)}</span>
        </button>
        <button
          type="button" className="btn btn-ghost" disabled={gravando}
          onClick={() => void aplicar('replanejada', () => onReplanejar(t.id, duasSemanas))}
        >
          +2 semanas <span className="tabular checkin-data">{formatarData(duasSemanas)}</span>
        </button>
      </div>

      <div className="checkin-passar">
        <select
          className="select-filter"
          aria-label="Passar para"
          value={para}
          onChange={e => setPara(e.target.value)}
        >
          <option value="">Passar para…</option>
          {pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <button
          type="button" className="btn btn-ghost" disabled={gravando || !para}
          onClick={() => void aplicar('passada', () => onPassar(t.id, para))}
        >
          Passar
        </button>
      </div>
    </ModalShell>
  );
}
