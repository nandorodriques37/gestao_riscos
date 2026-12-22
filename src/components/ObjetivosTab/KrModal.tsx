import { useRef, useState } from 'react';
import { useDraftGuard } from '../../hooks/useDraftGuard';
import type { Kr } from '../../types';
import { ModalShell } from '../common/ModalShell';
import { CampoArea, CampoNumero, CampoTexto } from '../common/Campo';

interface KrModalProps {
  /** Ausente = criação. */
  kr?: Kr;
  /** O objetivo dono do KR — fixo: o servidor recusa trocar. */
  objetivoNome: string;
  /** "KR 2": posição dentro do objetivo. */
  rotulo: string;
  onSalvar: (dados: Record<string, unknown>) => Promise<boolean>;
  onExcluir?: () => void;
  onClose: () => void;
  erro?: string | null;
}

const NOVO = {
  titulo: '', descricao: '', fonte: '', unidade: '',
  baseline: null as number | null, meta: null as number | null, inicio: '', prazo: '',
};

/**
 * O resultado-chave: o que mede, de onde parte, aonde chega e até quando.
 *
 * Só o título é obrigatório. Partida, meta e prazo em branco gravam do mesmo
 * jeito e o KR vira "Meta vaga" na revisão — travar a gravação impediria
 * anotar o KR que ainda está sendo definido.
 */
export function KrModal({ kr, objetivoNome, rotulo, onSalvar, onExcluir, onClose, erro }: KrModalProps) {
  const [d, setD] = useState(() => (kr
    ? {
        titulo: kr.titulo, descricao: kr.descricao, fonte: kr.fonte, unidade: kr.unidade,
        baseline: kr.baseline, meta: kr.meta, inicio: kr.inicio ?? '', prazo: kr.prazo ?? '',
      }
    : NOVO));
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState('');
  const inicial = useRef(JSON.stringify(d));
  const ocupado = useRef(false);
  const [fechar, dialogoDescarte] = useDraftGuard(JSON.stringify(d) !== inicial.current, salvando, onClose);
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD(p => ({ ...p, [k]: v }));

  const prazoAntes = !!d.inicio && !!d.prazo && d.prazo < d.inicio;
  const podeSalvar = d.titulo.trim().length > 0 && !prazoAntes && !salvando;
  const direcao = d.baseline != null && d.meta != null && d.baseline !== d.meta
    ? (d.meta < d.baseline ? 'Descer é melhorar: a meta é menor que o ponto de partida.' : 'Subir é melhorar: a meta é maior que o ponto de partida.')
    : null;

  async function salvar() {
    if (ocupado.current) return;
    ocupado.current = true;
    setFalha('');
    setSalvando(true);
    let ok = false;
    try {
      ok = await onSalvar({ ...d, inicio: d.inicio || null, prazo: d.prazo || null });
    } catch {
      setFalha('Não foi possível salvar. Seu rascunho foi mantido.');
    } finally {
      ocupado.current = false;
      setSalvando(false);
    }
    if (ok) onClose();
    else setFalha(f => f || 'Não foi possível salvar. Revise os campos e tente novamente.');
  }

  return (
    <>
      <ModalShell
        titulo={kr ? `Editar ${rotulo}` : `Novo ${rotulo}`}
        subtitulo={objetivoNome}
        onClose={fechar} busy={salvando} error={erro || falha}
        rodape={
          <>
            {onExcluir && (
              <button className="btn modal-btn-delete" disabled={salvando} onClick={onExcluir}>Excluir KR</button>
            )}
            <div className="modal-footer-actions">
              <button className="btn btn-ghost modal-cancelar" onClick={fechar}>Cancelar</button>
              <button className="btn modal-btn-save" onClick={() => { void salvar(); }} disabled={!podeSalvar}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </>
        }
      >
        <CampoTexto
          label="O que mede"
          valor={d.titulo}
          onChange={v => set('titulo', v)}
          placeholder="Ruptura %, dias de ciclo, WMAPE da previsão…"
        />
        <CampoArea
          label="Como se mede"
          valor={d.descricao}
          onChange={v => set('descricao', v)}
          placeholder="A fórmula ou o recorte: dias de estoque − dias de contas a pagar"
          linhas={2}
        />
        <div className="form-grid-2">
          <CampoTexto label="Fonte" valor={d.fonte} onChange={v => set('fonte', v)} placeholder="Relatório ou painel de onde sai o número" />
          <CampoTexto label="Unidade" valor={d.unidade} onChange={v => set('unidade', v)} placeholder="%, R$, dias" />
        </div>

        <div className="modal-section-title">Trilha</div>
        <div className="form-grid-2">
          <CampoNumero
            label="Ponto de partida"
            valor={d.baseline}
            onChange={v => set('baseline', v)}
            sufixo={d.unidade || undefined}
            ajuda="Onde o número estava quando o KR começou."
          />
          <CampoTexto
            label="Data do ponto de partida"
            tipo="date"
            valor={d.inicio}
            onChange={v => set('inicio', v)}
            ajuda="Em branco, a trilha começa na primeira leitura."
          />
          <CampoNumero
            label="Meta"
            valor={d.meta}
            onChange={v => set('meta', v)}
            sufixo={d.unidade || undefined}
            ajuda={direcao ?? 'A direção sai dos números: meta menor que a partida quer dizer descer.'}
          />
          <CampoTexto label="Prazo" tipo="date" valor={d.prazo} onChange={v => set('prazo', v)} />
        </div>
        {prazoAntes && <div className="form-aviso" role="alert">O prazo vem antes do ponto de partida.</div>}
      </ModalShell>
      {dialogoDescarte}
    </>
  );
}
