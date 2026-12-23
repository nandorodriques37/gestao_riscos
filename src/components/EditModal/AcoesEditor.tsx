import { useRef, useState } from 'react';
import { IniciativaPicker } from '../common/IniciativaPicker';
import { useConfirmacao } from '../common/Confirmacao';
import type { Iniciativa, Objetivo, Pessoa } from '../../types';
import { ROTULO_STATUS_ACAO, ROTULO_STATUS_INICIATIVA } from '../../lib/portfolioLabels';
import {
  linhaAtrasada, linhaVazia, STATUS_EDITAVEIS, type LinhaPlano,
} from '../../lib/planoDeAcao';

interface AcoesEditorProps {
  linhas: LinhaPlano[];
  onChange: (linhas: LinhaPlano[]) => void;
  /** Id do <datalist> de responsáveis já declarado pelo modal. */
  responsavelListId: string;
  /** Para mostrar dentro de qual iniciativa cada mitigação é executada. */
  iniciativas: Iniciativa[];
  objetivos: Objetivo[];
  pessoas: Pessoa[];
  onAbrirIniciativa: (id: string) => void;
  /** Promover uma mitigação autônoma a iniciativa. */
  onPromover: (linha: LinhaPlano) => void;
}

/**
 * Lista editável do plano de ação. Cada ação é um cartão com o que fazer, quem
 * faz, até quando, em que pé está — e, agora, para onde ela foi: autônoma, ou
 * executada dentro de uma iniciativa.
 *
 * O plano vive só em `acoes_risco`. Antes existia uma segunda cópia dentro do
 * próprio registro de risco, e este editor mexia nela enquanto as listas e as
 * métricas liam a outra. Continua sendo rascunho: nada vai ao servidor até o
 * modal salvar.
 */
export function AcoesEditor({
  linhas, onChange, responsavelListId, iniciativas, objetivos, pessoas, onAbrirIniciativa, onPromover,
}: AcoesEditorProps) {
  // Guarda o id da linha recém-criada para focar sua descrição assim que o
  // React a montar (o botão de adicionar fica abaixo da lista).
  const novoIdRef = useRef<string | null>(null);
  const [vinculando, setVinculando] = useState<string | null>(null);
  const [confirmar, dialogoConfirmacao] = useConfirmacao();
  const iniciativaPorId = new Map(iniciativas.map(i => [i.id, i]));

  function patchLinha(id: string, patch: Partial<LinhaPlano>) {
    onChange(linhas.map(l => (l.id === id ? { ...l, ...patch } : l)));
  }

  /**
   * Remover uma mitigação que está dentro de uma iniciativa deixa a iniciativa
   * sem cobrir aquele risco — e em silêncio, se ninguém avisar. Avisa, mas não
   * bloqueia: travar prenderia o usuário a uma linha errada.
   */
  async function removeLinha(linha: LinhaPlano) {
    const ini = linha.iniciativa_id ? iniciativaPorId.get(linha.iniciativa_id) : undefined;
    if (ini && !(await confirmar({
      titulo: `Remover a mitigação de "${ini.nome || 'iniciativa sem nome'}"?`,
      consequencia: 'A iniciativa deixa de cobrir este risco — e o risco volta a contar como sem '
        + 'tratamento, se não sobrar nenhuma outra ação. Se a ideia é só marcar que ela foi '
        + 'abandonada, use o status "Cancelada" no lugar.',
      rotuloConfirmar: 'Remover mitigação',
    }))) return;
    onChange(linhas.filter(l => l.id !== linha.id));
  }

  function addLinha() {
    const nova = linhaVazia();
    novoIdRef.current = nova.id;
    onChange([...linhas, nova]);
  }

  function focarSeNovo(el: HTMLTextAreaElement | null, id: string) {
    if (el && novoIdRef.current === id) {
      novoIdRef.current = null;
      el.focus();
    }
  }

  return (
    <div className="acoes-list">
      {linhas.map((linha, i) => {
        const atrasada = linhaAtrasada(linha);
        const ini = linha.iniciativa_id ? iniciativaPorId.get(linha.iniciativa_id) : undefined;
        return (
          <div className="acao-card" key={linha.id} data-em-iniciativa={Boolean(ini)}>
            <div className="acao-card-head">
              <span className="acao-card-title">Ação {i + 1}</span>
              <button
                type="button"
                className="delete-btn"
                aria-label={`Remover ação ${i + 1}`}
                title="Remover ação"
                onClick={() => { void removeLinha(linha); }}
              >
                ×
              </button>
            </div>

            <textarea
              className="modal-textarea acao-descricao"
              rows={2}
              ref={el => focarSeNovo(el, linha.id)}
              aria-label={`Ação ${i + 1}`}
              placeholder="O que será feito"
              value={linha.descricao}
              onChange={e => patchLinha(linha.id, { descricao: e.target.value })}
            />

            <div className="modal-grid-3">
              <div>
                <label className="modal-field-label" htmlFor={`dono-${linha.id}`}>Responsável</label>
                <input
                  id={`dono-${linha.id}`}
                  className="modal-input"
                  list={responsavelListId}
                  aria-label={`Responsável pela ação ${i + 1}`}
                  placeholder="Quem"
                  value={linha.dono}
                  onChange={e => patchLinha(linha.id, { dono: e.target.value })}
                />
              </div>
              <div>
                <label className="modal-field-label" htmlFor={`prazo-${linha.id}`}>Prazo</label>
                <div className="acao-prazo">
                  <input
                    id={`prazo-${linha.id}`}
                    className="modal-input"
                    type="date"
                    aria-label={`Prazo da ação ${i + 1}`}
                    value={linha.prazo}
                    onChange={e => patchLinha(linha.id, { prazo: e.target.value })}
                  />
                  {atrasada && <span className="badge" data-badge="risco">Atrasado</span>}
                </div>
              </div>
              <div>
                <label className="modal-field-label" htmlFor={`status-${linha.id}`}>Status</label>
                <select
                  id={`status-${linha.id}`}
                  className="modal-input"
                  aria-label={`Status da ação ${i + 1}`}
                  value={linha.status || 'aberta'}
                  onChange={e => patchLinha(linha.id, { status: e.target.value as LinhaPlano['status'] })}
                >
                  {STATUS_EDITAVEIS.map(s => (
                    <option key={s} value={s}>{ROTULO_STATUS_ACAO[s]}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Para onde a mitigação foi. É a informação que o plano em texto
                nunca teve, e a que explica o estado de tratamento do risco. */}
            <div className="acao-destino">
              {ini ? <><span>Dentro de</span><button type="button" className="link-ini" onClick={() => onAbrirIniciativa(ini.id)}>{ini.nome}</button><span>· {ROTULO_STATUS_INICIATIVA[ini.status]}</span></> : <span className="muted">Ação autônoma</span>}
              {linha.status !== 'cancelada' && <>
                <button type="button" className="link-ini" onClick={() => setVinculando(vinculando === linha.id ? null : linha.id)}>{ini ? 'Alterar vínculo' : 'Vincular a uma iniciativa'}</button>
                {!ini && <button type="button" className="link-ini" disabled={!linha.descricao.trim()} onClick={() => onPromover(linha)}>{linha.nova ? 'Salvar ação e criar iniciativa' : 'Criar iniciativa'}</button>}
              </>}
            </div>
            {vinculando === linha.id && <IniciativaPicker iniciativas={iniciativas} objetivos={objetivos} pessoas={pessoas}
              value={linha.iniciativa_id} onChange={id => { patchLinha(linha.id, { iniciativa_id: id }); setVinculando(null); }} />}
          </div>
        );
      })}

      {linhas.length === 0 && (
        <div className="acoes-empty">Nenhuma ação cadastrada.</div>
      )}

      <button type="button" className="acoes-add" onClick={addLinha}>+ Adicionar ação</button>
      {dialogoConfirmacao}
    </div>
  );
}
