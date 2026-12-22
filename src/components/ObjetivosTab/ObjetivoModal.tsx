import { useDraftGuard } from '../../hooks/useDraftGuard';
import { useRef, useState } from 'react';
import type { Objetivo, Pessoa } from '../../types';
import { HORIZONTES, STATUS_OBJETIVO } from '../../types';
import { ROTULO_HORIZONTE, ROTULO_STATUS_OBJETIVO } from '../../lib/portfolioLabels';
import { ModalShell } from '../common/ModalShell';
import { CampoTexto, CampoArea, CampoSelect, CampoRef } from '../common/Campo';

interface ObjetivoModalProps {
  /** Ausente = criação. */
  objetivo?: Objetivo;
  pessoas: Pessoa[];
  onSalvar: (dados: Record<string, unknown>) => Promise<boolean>;
  onExcluir?: () => void;
  onClose: () => void;
  erro?: string | null;
}

// Indicador, unidade, partida e meta saíram daqui: o número do objetivo mora
// nos KRs (`KrModal`). As colunas antigas ficam no banco, congeladas.
const NOVO = {
  descricao: '', horizonte: '' as Objetivo['horizonte'],
  prazo: '', dono_id: null as string | null, status: 'ativo' as Objetivo['status'],
};

/**
 * Formulário de objetivo. Diferente do `EditModal` de risco, aqui o rascunho só
 * vai ao servidor no salvar: objetivo é entidade de poucos itens, editada
 * raramente, e um PATCH por tecla não compra nada.
 */
export function ObjetivoModal({ objetivo, pessoas, onSalvar, onExcluir, onClose, erro }: ObjetivoModalProps) {
  const [d, setD] = useState(() => (objetivo
    ? {
        descricao: objetivo.descricao, horizonte: objetivo.horizonte,
        prazo: objetivo.prazo ?? '', dono_id: objetivo.dono_id, status: objetivo.status,
      }
    : NOVO));
  const [salvando, setSalvando] = useState(false);
  const initial = useRef(JSON.stringify(d));
  const busy = useRef(false);
  const [falha, setFalha] = useState('');
  const [fechar, dialogoDescarte] = useDraftGuard(JSON.stringify(d) !== initial.current, salvando, onClose);

  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD(p => ({ ...p, [k]: v }));

  async function salvar() {
    if (busy.current) return;
    busy.current = true; setFalha('');
    setSalvando(true);
    let ok = false;
    try { ok = await onSalvar({ ...d, prazo: d.prazo || null });
    } catch { setFalha('Não foi possível salvar. Seu rascunho foi mantido.'); }
    finally { busy.current = false; setSalvando(false); }
    if (ok) onClose(); else setFalha('Não foi possível salvar. Revise os campos e tente novamente.');
  }

  const podeSalvar = d.descricao.trim().length > 0 && !salvando;

  return (
    <>
    <ModalShell
      titulo={objetivo ? 'Editar objetivo' : 'Novo objetivo'}
      subtitulo="O porquê do portfólio. Poucos e ativos — três a seis dão conta de um ano."
      onClose={fechar} busy={salvando} error={erro || falha}
      rodape={
        <>
          {onExcluir && (
            <button className="btn modal-btn-delete" disabled={salvando} onClick={onExcluir}>Excluir</button>
          )}
          <div className="modal-footer-actions">
            <button className="btn btn-ghost modal-cancelar" onClick={fechar}>Cancelar</button>
            <button
              className="btn modal-btn-save"
              onClick={() => { void salvar(); }}
              disabled={!podeSalvar}
            >
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </>
      }
    >
      <CampoArea
        label="Objetivo"
        valor={d.descricao}
        onChange={v => set('descricao', v)}
        placeholder="Resultado de negócio buscado — não a atividade que leva até ele"
        linhas={2}
      />

      <div className="form-grid-2">
        <CampoSelect
          label="Horizonte"
          valor={d.horizonte}
          onChange={v => set('horizonte', v)}
          opcoes={HORIZONTES}
          rotulo={v => ROTULO_HORIZONTE[v]}
          vazio="Sem horizonte"
        />
        <CampoTexto
          label="Prazo"
          tipo="date"
          valor={d.prazo}
          onChange={v => set('prazo', v)}
        />
        <CampoRef
          label="Dono"
          valor={d.dono_id}
          onChange={v => set('dono_id', v)}
          opcoes={pessoas.map(p => ({ id: p.id, nome: p.nome }))}
          vazio="Sem dono"
        />
        <CampoSelect
          label="Status"
          valor={d.status}
          onChange={v => set('status', v)}
          opcoes={STATUS_OBJETIVO}
          rotulo={v => ROTULO_STATUS_OBJETIVO[v]}
        />
      </div>
      <p className="campo-ajuda">
        O número que diz se o objetivo anda é o resultado-chave (KR): de um a três por objetivo,
        definidos no Plano depois de salvar.
      </p>
    </ModalShell>
    {dialogoDescarte}
    </>
  );
}
