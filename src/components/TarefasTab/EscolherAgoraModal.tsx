import { useState } from 'react';
import { ModalShell } from '../common/ModalShell';
import { LIMITE_AGORA } from '../../lib/filaTarefas';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { formatarData } from '../../lib/portfolioLabels';

interface EscolherAgoraModalProps {
  pessoa: string;
  /** As abertas da pessoa no Agora, já na ordem da faixa (atrasada e crítica antes). */
  linhas: EnrichedTaskRow[];
  /** Move para Próximo as que ficaram de fora. Devolve quantas falharam. */
  onConfirmar: (idsParaProximo: string[]) => Promise<number>;
  onClose: () => void;
}

/**
 * Quem passou do limite do Agora escolhe as 3 que ficam; o resto vai para
 * Próximo. Vem marcado com as 3 primeiras da ordem da faixa — a sugestão é a
 * mesma régua que a Lista usa para ordenar o Agora. Não marca mais que 3: o
 * servidor aceitaria (a tarefa já está lá), mas o limite deixaria de valer.
 */
export function EscolherAgoraModal({ pessoa, linhas, onConfirmar, onClose }: EscolherAgoraModalProps) {
  const [ficam, setFicam] = useState<Set<string>>(
    () => new Set(linhas.slice(0, LIMITE_AGORA).map(r => r.task.id)),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const mover = linhas.filter(r => !ficam.has(r.task.id)).map(r => r.task.id);
  const cheio = ficam.size >= LIMITE_AGORA;

  function alternar(id: string) {
    setFicam(prev => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id);
      else if (novo.size < LIMITE_AGORA) novo.add(id);
      return novo;
    });
  }

  async function confirmar() {
    setSalvando(true);
    setErro(null);
    const falhas = await onConfirmar(mover);
    setSalvando(false);
    if (falhas === 0) { onClose(); return; }
    setErro(falhas === 1
      ? 'Uma tarefa não foi movida. Tente de novo.'
      : `${falhas} tarefas não foram movidas. Tente de novo.`);
  }

  const verbo = mover.length === 0
    ? 'Nada a mover'
    : `Manter ${ficam.size} e mover ${mover.length} para Próximo`;

  return (
    <ModalShell
      titulo={`Agora de ${pessoa}`}
      subtitulo={`${linhas.length} tarefas no Agora; o limite é ${LIMITE_AGORA}. Marque as que ficam — as outras vão para Próximo.`}
      onClose={onClose}
      busy={salvando}
      error={erro}
      rodape={(
        <div className="modal-footer-actions">
          <button type="button" className="btn btn-ghost modal-cancelar" onClick={onClose}>Cancelar</button>
          <button
            type="button"
            className="btn modal-btn-save"
            disabled={salvando || mover.length === 0}
            onClick={() => { void confirmar(); }}
          >
            {salvando ? 'Movendo…' : verbo}
          </button>
        </div>
      )}
    >
      <p className="escolher-agora-conta tabular" aria-live="polite">
        {ficam.size} de {LIMITE_AGORA} escolhidas
      </p>
      <ul className="escolher-agora-lista">
        {linhas.map(r => {
          const marcada = ficam.has(r.task.id);
          return (
            <li key={r.task.id} className="escolher-agora-item" data-desmarcada={!marcada || undefined}>
              <label className="escolher-agora-check">
                <input
                  type="checkbox"
                  checked={marcada}
                  disabled={!marcada && cheio}
                  onChange={() => alternar(r.task.id)}
                />
                <span className="escolher-agora-nome">{r.task.tarefa || 'Tarefa sem título'}</span>
              </label>
              <span className="escolher-agora-meta tabular">
                {r.atrasada && <span className="badge" data-badge="risco">atrasada</span>}
                {r.task.prazo ? formatarData(r.task.prazo) : 'sem prazo'}
              </span>
            </li>
          );
        })}
      </ul>
    </ModalShell>
  );
}
