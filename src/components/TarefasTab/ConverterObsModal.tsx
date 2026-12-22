import { useState } from 'react';
import { ModalShell } from '../common/ModalShell';
import type { StoredTask } from '../../types';
import type { LinhaDaPrevia } from '../../lib/camposDaObs';

interface ConverterObsModalProps {
  /** A prévia, congelada ao abrir: o polling não troca a lista no meio da leitura. */
  previa: LinhaDaPrevia<StoredTask>[];
  /** Grava as marcadas. Devolve quantas mudaram, ou a mensagem do servidor. */
  onConfirmar: (itens: { id: string; version: number }[]) => Promise<{ n: number } | { erro: string }>;
  onClose: () => void;
}

/**
 * Prévia da conversão das Observações em "Quem aguarda" e "Origem": uma linha
 * por tarefa, com o texto de onde veio e o que vai para cada campo. Nada é
 * gravado antes de "Preencher". As Observações não mudam, e campo já
 * preenchido não é tocado — a prévia só lista o que está vazio.
 */
export function ConverterObsModal({ previa, onConfirmar, onClose }: ConverterObsModalProps) {
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(previa.map(l => l.tarefa.id)));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<number | null>(null);

  function alternar(id: string) {
    setMarcadas(prev => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id); else novo.add(id);
      return novo;
    });
  }

  async function confirmar() {
    setSalvando(true);
    setErro(null);
    const r = await onConfirmar(previa.filter(l => marcadas.has(l.tarefa.id))
      .map(l => ({ id: l.tarefa.id, version: l.tarefa.version })));
    setSalvando(false);
    if ('erro' in r) setErro(r.erro);
    else setFeito(r.n);
  }

  const n = marcadas.size;
  const todas = n === previa.length;

  return (
    <ModalShell
      titulo="Preencher a partir das Observações"
      subtitulo={feito != null
        ? undefined
        : `${previa.length} ${previa.length === 1 ? 'tarefa traz' : 'tarefas trazem'} "Quem aguarda" ou "Origem" escritos nas Observações. Confira e desmarque o que não quiser; as Observações ficam como estão.`}
      onClose={onClose}
      busy={salvando}
      error={erro}
      largo
      rodape={(
        <div className="modal-footer-actions">
          {feito != null ? (
            <button type="button" className="btn modal-btn-save" onClick={onClose}>Fechar</button>
          ) : (
            <>
              <button type="button" className="btn btn-ghost modal-cancelar" onClick={onClose}>Cancelar</button>
              <button
                type="button"
                className="btn modal-btn-save"
                disabled={salvando || n === 0}
                onClick={() => { void confirmar(); }}
              >
                {salvando ? 'Preenchendo…' : `Preencher ${n} ${n === 1 ? 'tarefa' : 'tarefas'}`}
              </button>
            </>
          )}
        </div>
      )}
    >
      {feito != null ? (
        <p className="converter-obs-feito" role="status">
          {feito === 1 ? '1 tarefa preenchida.' : `${feito} tarefas preenchidas.`} As Observações continuam como estavam.
        </p>
      ) : (
        <>
          <div className="converter-obs-topo">
            <span className="tabular" aria-live="polite">{n} de {previa.length} marcadas</span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setMarcadas(todas ? new Set() : new Set(previa.map(l => l.tarefa.id)))}
            >
              {todas ? 'Desmarcar todas' : 'Marcar todas'}
            </button>
          </div>
          <ul className="converter-obs-lista">
            {previa.map(({ tarefa, patch }) => {
              const marcada = marcadas.has(tarefa.id);
              return (
                <li key={tarefa.id} className="converter-obs-item" data-desmarcada={!marcada || undefined}>
                  <label className="converter-obs-check">
                    <input type="checkbox" checked={marcada} onChange={() => alternar(tarefa.id)} />
                    <span className="converter-obs-nome">{tarefa.tarefa || 'Tarefa sem título'}</span>
                  </label>
                  <dl className="converter-obs-campos">
                    {patch.quem_aguarda && (<><dt>Quem aguarda</dt><dd>{patch.quem_aguarda}</dd></>)}
                    {patch.origem && (<><dt>Origem</dt><dd>{patch.origem}</dd></>)}
                  </dl>
                  <p className="converter-obs-fonte" title={tarefa.obs}>{tarefa.obs}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </ModalShell>
  );
}
