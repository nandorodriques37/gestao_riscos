import { useId, useMemo, useState } from 'react';
import type { Iniciativa, Marco } from '../../types';
import { useDraftGuard } from '../../hooks/useDraftGuard';
import { fimDaIniciativa } from '../../lib/planoKr';
import { formatarData, plural } from '../../lib/portfolioLabels';
import { ModalShell } from '../common/ModalShell';
import { CampoArea } from '../common/Campo';
import { dataPlanoMarco } from '../../lib/marcos';

interface ReplanejarModalProps {
  /** As iniciativas do lote, na ordem da lista. Todas começam marcadas. */
  iniciativas: Iniciativa[];
  marcos: Marco[];
  hoje: string;
  onReplanejar: (dados: {
    motivo: string;
    iniciativas: { id: string; version: number; fim_plano_atual: string }[];
    marcos: { id: string; version: number; data_plano_atual: string }[];
  }) => Promise<boolean>;
  onClose: () => void;
  erro?: string | null;
}

/** Marcos que ainda podem mudar de data: o que foi entregue ou cancelado fica. */
function pendentesDe(marcos: Marco[], iniciativaId: string): Marco[] {
  return marcos
    .filter(m => m.iniciativa_id === iniciativaId && m.status !== 'entregue' && m.status !== 'cancelado')
    .sort((a, b) => (dataPlanoMarco(a) ?? '9999').localeCompare(dataPlanoMarco(b) ?? '9999'));
}

/**
 * Replanejar em lote: o novo fim de cada iniciativa e a nova data de cada
 * marco pendente numa grade só, com UM motivo para o lote.
 *
 * Campo em branco é "não muda". O servidor grava tudo numa transação e guarda
 * a data que vigorava como original quando ela ainda não existia — o atraso
 * continua medido contra o plano de antes.
 */
export function ReplanejarModal({ iniciativas: iniciativasVivas, marcos: marcosVivos, hoje, onReplanejar, onClose, erro }: ReplanejarModalProps) {
  // Retrato da abertura: lista e versões congeladas. As props vêm do polling;
  // lidas no envio, a versão nova de quem editou no meio passaria como a
  // nossa e o 409 nunca dispararia, e a iniciativa que outro replanejou
  // sumiria da grade levando a data digitada.
  const [{ iniciativas, marcos }] = useState(() => ({ iniciativas: iniciativasVivas, marcos: marcosVivos }));
  const [marcadas, setMarcadas] = useState(() => new Set(iniciativas.map(i => i.id)));
  const [fins, setFins] = useState<Record<string, string>>({});
  const [datas, setDatas] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState('');
  const [mesmoFim, setMesmoFim] = useState('');
  const [salvando, setSalvando] = useState(false);
  const idMesmo = useId();

  const alterado = motivo.trim() !== '' || Object.values(fins).some(Boolean) || Object.values(datas).some(Boolean);
  const [fechar, dialogoDescarte] = useDraftGuard(alterado, salvando, onClose);

  const pendentes = useMemo(
    () => new Map(iniciativas.map(i => [i.id, pendentesDe(marcos, i.id)])),
    [iniciativas, marcos],
  );

  const escolhidas = iniciativas.filter(i => marcadas.has(i.id));
  const itensIni = escolhidas
    .filter(i => fins[i.id] && fins[i.id] !== fimDaIniciativa(i))
    .map(i => ({ id: i.id, version: i.version, fim_plano_atual: fins[i.id] }));
  const itensMarcos = escolhidas.flatMap(i => (pendentes.get(i.id) ?? [])
    .filter(m => datas[m.id] && datas[m.id] !== dataPlanoMarco(m))
    .map(m => ({ id: m.id, version: m.version, data_plano_atual: datas[m.id] })));
  const total = itensIni.length + itensMarcos.length;
  // Fim antes de algum marco novo da mesma iniciativa: o plano não fecha.
  const incoerentes = escolhidas.filter(i => {
    const fim = fins[i.id] || fimDaIniciativa(i);
    return fim != null && (pendentes.get(i.id) ?? []).some(m => {
      const d = datas[m.id] || dataPlanoMarco(m);
      return d != null && d > fim;
    });
  });
  const noPassado = itensIni.filter(x => x.fim_plano_atual < hoje).length
    + itensMarcos.filter(x => x.data_plano_atual < hoje).length;
  const podeSalvar = total > 0 && motivo.trim() !== '' && !salvando;

  function alternar(id: string) {
    setMarcadas(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  function aplicarMesmoFim() {
    if (!mesmoFim) return;
    setFins(prev => ({ ...prev, ...Object.fromEntries(escolhidas.map(i => [i.id, mesmoFim])) }));
  }

  async function salvar() {
    if (!podeSalvar) return;
    setSalvando(true);
    const ok = await onReplanejar({ motivo: motivo.trim(), iniciativas: itensIni, marcos: itensMarcos });
    setSalvando(false);
    if (ok) onClose();
  }

  return (
    <>
      <ModalShell
        largo
        titulo="Replanejar em lote"
        subtitulo={`${plural(iniciativas.length, 'iniciativa', 'iniciativas')} com fim vencido · campo em branco não muda`}
        onClose={fechar}
        busy={salvando}
        error={erro}
        rodape={
          <div className="modal-footer-actions">
            <span className="replanejar-resumo" role="status">
              {total === 0 ? 'Nenhuma data nova ainda' : `${plural(total, 'data muda', 'datas mudam')}`}
            </span>
            <button className="btn btn-ghost modal-cancelar" onClick={fechar}>Cancelar</button>
            <button className="btn modal-btn-save" disabled={!podeSalvar} onClick={() => { void salvar(); }}>
              {salvando ? 'Replanejando…' : 'Replanejar'}
            </button>
          </div>
        }
      >
        <CampoArea
          label="Motivo do replanejamento"
          valor={motivo}
          onChange={setMotivo}
          linhas={2}
          placeholder="Por que as datas mudam — vale para todo o lote"
          ajuda="Obrigatório. Vai para a trilha de cada iniciativa e marco alterado, com o seu nome."
        />

        <div className="replanejar-mesmo">
          <label className="modal-field-label" htmlFor={idMesmo}>Mesmo fim para as marcadas</label>
          <div className="replanejar-mesmo-linha">
            <input id={idMesmo} className="modal-input" type="date" value={mesmoFim} onChange={e => setMesmoFim(e.target.value)} />
            <button type="button" className="btn btn-ghost" disabled={!mesmoFim || escolhidas.length === 0} onClick={aplicarMesmoFim}>
              Aplicar
            </button>
          </div>
        </div>

        <ul className="replanejar-lista">
          {iniciativas.map(i => {
            const fim = fimDaIniciativa(i);
            const marcada = marcadas.has(i.id);
            const lista = pendentes.get(i.id) ?? [];
            return (
              <li key={i.id} className="replanejar-item" data-desmarcada={!marcada || undefined}>
                <div className="replanejar-cabeca">
                  <label className="replanejar-check">
                    <input type="checkbox" checked={marcada} onChange={() => alternar(i.id)} />
                    <span className="replanejar-nome">{i.nome || 'Iniciativa sem nome'}</span>
                  </label>
                  <span className="replanejar-antes">fim {fim ? formatarData(fim) : '—'}</span>
                  <label className="replanejar-data">
                    <span className="sr-only">Novo fim de {i.nome || 'iniciativa sem nome'}</span>
                    <input
                      type="date"
                      className="modal-input"
                      disabled={!marcada}
                      value={fins[i.id] ?? ''}
                      onChange={e => setFins(prev => ({ ...prev, [i.id]: e.target.value }))}
                    />
                  </label>
                </div>
                {lista.length > 0 && (
                  <ul className="replanejar-marcos">
                    {lista.map(m => (
                      <li key={m.id} className="replanejar-marco">
                        <span className="replanejar-marco-nome">{m.nome || 'Marco sem nome'}</span>
                        <span className="replanejar-antes">
                          {dataPlanoMarco(m) ? formatarData(dataPlanoMarco(m)) : 'sem data'}
                        </span>
                        <label className="replanejar-data">
                          <span className="sr-only">Nova data de {m.nome || 'marco sem nome'}</span>
                          <input
                            type="date"
                            className="modal-input"
                            disabled={!marcada}
                            value={datas[m.id] ?? ''}
                            onChange={e => setDatas(prev => ({ ...prev, [m.id]: e.target.value }))}
                          />
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        {(incoerentes.length > 0 || noPassado > 0) && (
          <div className="form-aviso" role="status">
            {incoerentes.length > 0 && (
              <p>
                {incoerentes.length === 1
                  ? `"${incoerentes[0].nome}" termina antes de um dos marcos.`
                  : `${incoerentes.length} iniciativas terminam antes de um dos seus marcos.`}
                {' '}Confira as datas: o servidor grava assim mesmo.
              </p>
            )}
            {noPassado > 0 && <p>{plural(noPassado, 'data nova já passou', 'datas novas já passaram')}: vão aparecer vencidas de novo.</p>}
          </div>
        )}

      </ModalShell>
      {dialogoDescarte}
    </>
  );
}
