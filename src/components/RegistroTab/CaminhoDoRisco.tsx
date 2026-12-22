import type { ReactNode } from 'react';
import type { SituacaoRisco, StatusAcaoRisco } from '../../types';
import { SITUACOES_RISCO } from '../../types';
import {
  AJUDA_SITUACAO, formatarData, formatarDataLonga, formatarMoeda,
  ROTULO_SITUACAO, ROTULO_STATUS_ACAO, ROTULO_STATUS_INICIATIVA,
} from '../../lib/portfolioLabels';
import type { LinhaRisco } from '../../lib/linhasDeRisco';
import { GlifoEstadoTarefa, type EstadoDaTarefa } from '../common/EstadoTarefa';

/** Aba do formulário do risco em que cada ação cai. */
export type AbaRisco = 'resumo' | 'tratamento';

const FORMA_ACAO: Record<StatusAcaoRisco, EstadoDaTarefa> = {
  '': 'a_fazer', aberta: 'a_fazer', em_andamento: 'em_andamento', concluida: 'concluida', cancelada: 'a_fazer',
};

export interface AcoesDoCaminho {
  onAbrirRisco: (id: string, aba?: AbaRisco) => void;
  onAbrirIniciativa: (id: string) => void;
  onAbrirObjetivo: (id: string) => void;
  /** Leva a ação para dentro de uma iniciativa, nova ou existente. */
  onVincular: (acaoId: string) => void;
}

/**
 * A linha aberta da Fila: o que foi feito e o que isso protege. Cada ação viva
 * com a iniciativa que a carrega e o objetivo que ela sustenta — ou, em alerta,
 * o elo que falta — e a situação declarada, que é decisão de quem cuida do
 * risco, nunca conta do sistema.
 */
export function CaminhoDoRisco({
  linha: l, id, botao, onSituacao, onAbrirRisco, onAbrirIniciativa, onAbrirObjetivo, onVincular,
}: AcoesDoCaminho & {
  linha: LinhaRisco;
  id: string;
  /** O botão da linha: no celular ele vem aqui, depois da evidência. */
  botao: ReactNode;
  onSituacao: (situacao: SituacaoRisco) => void;
}) {
  const r = l.risco;
  const situacao = r.situacao ?? '';
  return (
    <div className="caminho" id={id}>
      {l.caminhos.length === 0 && (
        <p className="caminho-vazio">{l.grupo === 'aceito' ? 'Risco aceito: não se cobra ação.' : 'Nenhuma ação no plano.'}</p>
      )}
      {l.caminhos.map(({ acao, iniciativa, objetivo, dono }) => (
        <div className="caminho-passos" key={acao.id}>
          <div className="caminho-passo" data-camada="trabalho">
            <span className="caminho-rotulo">Ação</span>
            <span className="caminho-nome">{acao.descricao}</span>
            <small>
              <GlifoEstadoTarefa estado={FORMA_ACAO[acao.status]} />
              {[ROTULO_STATUS_ACAO[acao.status], dono, acao.prazo && `prazo ${formatarData(acao.prazo)}`].filter(Boolean).join(' · ')}
            </small>
          </div>
          {iniciativa ? (
            <>
              <div className="caminho-passo" data-camada="iniciativa">
                <span className="caminho-rotulo">Iniciativa</span>
                <button type="button" className="caminho-nome caminho-link" onClick={() => onAbrirIniciativa(iniciativa.id)}>
                  {iniciativa.nome || 'Iniciativa sem nome'}
                </button>
                <small>
                  {ROTULO_STATUS_INICIATIVA[iniciativa.status]}
                  {l.grupo === 'em_tratamento' && iniciativa.status !== 'concluida' && '; o risco fecha quando ela concluir'}
                </small>
              </div>
              <div className="caminho-passo" data-camada="objetivo" data-solto={!objetivo || undefined}>
                <span className="caminho-rotulo">Objetivo</span>
                {objetivo ? (
                  <button type="button" className="caminho-nome caminho-link" onClick={() => onAbrirObjetivo(objetivo.id)}>
                    {objetivo.descricao || 'Objetivo sem descrição'}
                  </button>
                ) : <span className="caminho-nome">A iniciativa não tem objetivo</span>}
              </div>
            </>
          ) : (
            <div className="caminho-passo caminho-fim" data-solto="true">
              <span className="caminho-rotulo">Não sustenta objetivo</span>
              <span className="caminho-nome">A ação está fora de qualquer iniciativa.</span>
              <button type="button" className="link-ini" onClick={() => onVincular(acao.id)}>Vincular a uma iniciativa →</button>
            </div>
          )}
        </div>
      ))}
      <div className="caminho-pe">
        <label>
          Situação declarada
          <select className="select-filter" value={situacao} onChange={e => onSituacao(e.target.value as SituacaoRisco)}>
            <option value="">Sem situação</option>
            {SITUACOES_RISCO.map(s => <option key={s} value={s}>{ROTULO_SITUACAO[s]}</option>)}
          </select>
        </label>
        <span>
          {situacao
            ? `${r.data_situacao ? `Desde ${formatarDataLonga(r.data_situacao)}. ` : ''}${AJUDA_SITUACAO[situacao]}`
            : 'Sumiu sozinha? Obsoleto. Nunca foi risco? Descartado. Só o mitigado conta para o comitê.'}
        </span>
        {r.exposicao_rs != null && <span className="tabular">Exposição {formatarMoeda(r.exposicao_rs)}</span>}
        {!l.dono && (
          <span className="caminho-sem-dono">
            Risco sem dono · <button type="button" className="link-ini" onClick={() => onAbrirRisco(r.id, 'tratamento')}>definir dono</button>
          </span>
        )}
        <button type="button" className="link-ini caminho-abrir" onClick={() => onAbrirRisco(r.id)}>Abrir o risco →</button>
      </div>
      {botao && <div className="caminho-botao">{botao}</div>}
    </div>
  );
}
