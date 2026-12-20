import { useDraftGuard } from '../../hooks/useDraftGuard';
import { useState } from 'react';
import type { Kr, Medicao, Objetivo } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { hojeISO, leiturasPorKr, progressoDeSerie } from '../../lib/portfolioMetrics';
import { formatarData, formatarNumero } from '../../lib/portfolioLabels';
import { ModalShell } from '../common/ModalShell';
import { useConfirmacao } from '../common/Confirmacao';
import { CampoTexto, CampoNumero } from '../common/Campo';

interface MedicaoModalProps {
  objetivo: Objetivo;
  /** O KR medido. A leitura é sempre de um KR. */
  kr: Kr;
  /** Todos os KRs: leitura sem `kr_id` conta para o primeiro do objetivo. */
  krs: Kr[];
  /** "KR 2". */
  rotulo: string;
  medicoes: Medicao[];
  pf: UsePortfolio;
  onClose: () => void;
}

/**
 * Registro de leituras do indicador. É a tela que tira o "atingido" do campo da
 * fé: sem série, marcar um objetivo como alcançado é opinião.
 *
 * O histórico fica visível e apagável aqui mesmo — uma leitura errada precisa
 * poder sair, senão ela distorce a tendência para sempre.
 */
export function MedicaoModal({ objetivo, kr, krs, rotulo, medicoes, pf, onClose }: MedicaoModalProps) {
  const [data, setData] = useState(hojeISO());
  const [valor, setValor] = useState<number | null>(null);
  const [obs, setObs] = useState('');
  const [salvando, setSalvando] = useState(false);

  const [fechar, dialogoDescarte] = useDraftGuard(valor !== null || !!obs, salvando || pf.saving, onClose);
  const progresso = progressoDeSerie(leiturasPorKr(krs, medicoes).get(kr.id) ?? [], kr.baseline, kr.meta);
  const serie = progresso.serie;
  const unidade = kr.unidade ? ` ${kr.unidade}` : '';

  // A mesma regra de `leiturasPorKr`: leitura antiga, sem KR, é do KR 1.
  const ehPrimeiro = krs.find(k => k.objetivo_id === objetivo.id)?.id === kr.id;
  const daqui = medicoes
    .filter(m => m.kr_id === kr.id || (ehPrimeiro && m.kr_id == null && m.objetivo_id === objetivo.id))
    .sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''));

  async function registrar() {
    if (valor == null || !data) return;
    setSalvando(true);
    const ok = await pf.createEntidade('medicoes', {
      objetivo_id: objetivo.id, kr_id: kr.id, data, valor, obs,
    });
    setSalvando(false);
    if (ok) { setValor(null); setObs(''); }
  }

  const [confirmar, dialogoConfirmacao] = useConfirmacao();

  async function apagar(m: Medicao) {
    if (!(await confirmar({
      titulo: `Apagar a leitura de ${formatarData(m.data)}?`,
      consequencia: 'A leitura some da série e a tendência é recalculada sem ela.',
      rotuloConfirmar: 'Apagar leitura',
    }))) return;
    await pf.deleteEntidade('medicoes', m.id);
  }

  return (
    <>
    <ModalShell
      largo
      titulo={`Leituras · ${rotulo}${kr.titulo ? ` · ${kr.titulo}` : ''}`}
      subtitulo={objetivo.descricao}
      onClose={fechar} busy={salvando || pf.saving} error={pf.error}
      rodape={
        <div className="modal-footer-actions">
          <button className="btn btn-ghost" onClick={fechar}>Fechar</button>
        </div>
      }
    >
      <div className="stat-grid">
        <div className="stat">
          <div className="stat-label">Partida</div>
          <div className="stat-valor tabular">{formatarNumero(kr.baseline, 1)}{unidade}</div>
        </div>
        <div className="stat" data-destaque={progresso.atual != null}>
          <div className="stat-label">Hoje</div>
          <div className="stat-valor tabular">
            {progresso.atual == null ? '—' : `${formatarNumero(progresso.atual, 1)}${unidade}`}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Meta</div>
          <div className="stat-valor tabular">{formatarNumero(kr.meta, 1)}{unidade}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Leituras</div>
          <div className="stat-valor tabular">{serie.length}</div>
        </div>
      </div>

      <div className="modal-section-title">Nova leitura</div>
      <div className="form-grid-3">
        <CampoTexto label="Data" tipo="date" valor={data} onChange={setData} />
        <CampoNumero
          label="Valor"
          valor={valor}
          onChange={setValor}
          sufixo={kr.unidade || undefined}
        />
        <CampoTexto
          label="Observação"
          valor={obs}
          onChange={setObs}
          placeholder="De onde saiu o número"
        />
      </div>
      <div className="actions-row modal-bloco">
        <button
          className="btn btn-navy"
          onClick={() => { void registrar(); }}
          disabled={salvando || valor == null || !data}
        >
          {salvando ? 'Registrando…' : 'Registrar leitura'}
        </button>
      </div>

      {kr.baseline == null || kr.meta == null ? (
        <div className="form-aviso">
          Este KR está sem ponto de partida ou sem meta. As leituras são gravadas do mesmo jeito,
          mas sem os dois extremos não há caminho para medir — o KR fica como meta vaga.
        </div>
      ) : null}

      <div className="modal-section-title">Histórico</div>
      {daqui.length === 0 ? (
        <div className="campo-ajuda">
          Nenhuma leitura ainda. A primeira já vale: com ela o KR deixa de ser uma
          intenção com número no fim.
        </div>
      ) : (
        <table className="marcos-tabela">
          <thead>
            <tr>
              <th>Data</th>
              <th className="num">Valor</th>
              <th>Observação</th>
              <th className="col-acao" />
            </tr>
          </thead>
          <tbody>
            {daqui.map(m => (
              <tr key={m.id}>
                <td className="num">{formatarData(m.data)}</td>
                <td className="num" data-rotulo="Valor">{formatarNumero(m.valor, 1)}{unidade}</td>
                <td data-rotulo="Observação">{m.obs || '—'}</td>
                <td>
                  <button className="link-ini" onClick={() => { void apagar(m); }}>Apagar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalShell>
    {dialogoConfirmacao}
    {dialogoDescarte}
    </>
  );
}
