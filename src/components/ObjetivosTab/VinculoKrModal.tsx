import { useId, useMemo, useState } from 'react';
import type { Iniciativa, Kr, Objetivo } from '../../types';
import { iniciativaAberta } from '../../lib/planoKr';
import { chaveDoNome } from '../../lib/nomes';
import { ModalShell } from '../common/ModalShell';

/** De um lado o KR escolhe a iniciativa; do outro, a iniciativa escolhe o KR. */
export type AlvoVinculo =
  | { tipo: 'kr'; kr: Kr; rotulo: string }
  | { tipo: 'iniciativa'; iniciativa: Iniciativa };

interface VinculoKrModalProps {
  alvo: AlvoVinculo;
  objetivos: Objetivo[];
  krs: Kr[];
  iniciativas: Iniciativa[];
  onVincular: (iniciativa: Iniciativa, kr: Kr) => Promise<boolean>;
  onClose: () => void;
  erro?: string | null;
}

interface Opcao {
  id: string;
  titulo: string;
  apoio: string;
  /** A iniciativa muda de objetivo ao vincular. */
  muda: boolean;
  iniciativa: Iniciativa;
  kr: Kr;
}

/**
 * Liga iniciativa a KR. Ao vincular, a iniciativa passa para o objetivo do
 * KR — o servidor recusa KR de outro objetivo, então a tela manda os dois
 * campos juntos, e diz isso ANTES de a pessoa confirmar.
 */
export function VinculoKrModal({ alvo, objetivos, krs, iniciativas, onVincular, onClose, erro }: VinculoKrModalProps) {
  const [busca, setBusca] = useState('');
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const idBusca = useId();
  const nomeObjetivo = useMemo(() => new Map(objetivos.map(o => [o.id, o.descricao || 'Objetivo sem descrição'])), [objetivos]);

  const opcoes: Opcao[] = useMemo(() => {
    if (alvo.tipo === 'kr') {
      const { kr } = alvo;
      return iniciativas
        .filter(i => iniciativaAberta(i) && i.kr_id !== kr.id)
        .map(i => ({
          id: i.id,
          titulo: i.nome || 'Iniciativa sem nome',
          apoio: i.objetivo_id === kr.objetivo_id
            ? 'deste objetivo'
            : `hoje em ${nomeObjetivo.get(i.objetivo_id ?? '') ?? 'outro objetivo'}`,
          muda: i.objetivo_id !== kr.objetivo_id,
          iniciativa: i,
          kr,
        }))
        // As do próprio objetivo primeiro: é onde o vínculo costuma estar.
        .sort((a, b) => Number(a.muda) - Number(b.muda) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
    }
    const { iniciativa } = alvo;
    const ativos = new Set(objetivos.filter(o => o.status === 'ativo').map(o => o.id));
    const numero = new Map<string, number>();
    for (const k of krs) {
      if (!k.objetivo_id) continue;
      numero.set(k.id, krs.filter(x => x.objetivo_id === k.objetivo_id).indexOf(k) + 1);
    }
    return krs
      .filter(k => k.objetivo_id && ativos.has(k.objetivo_id) && k.id !== iniciativa.kr_id)
      .map(k => ({
        id: k.id,
        titulo: `KR ${numero.get(k.id)} · ${k.titulo || 'sem título'}`,
        apoio: nomeObjetivo.get(k.objetivo_id ?? '') ?? '',
        muda: k.objetivo_id !== iniciativa.objetivo_id,
        iniciativa,
        kr: k,
      }))
      .sort((a, b) => Number(a.muda) - Number(b.muda) || a.apoio.localeCompare(b.apoio, 'pt-BR'));
  }, [alvo, iniciativas, krs, objetivos, nomeObjetivo]);

  const chave = chaveDoNome(busca.trim());
  const visiveis = chave
    ? opcoes.filter(o => chaveDoNome(`${o.titulo} ${o.apoio}`).includes(chave))
    : opcoes;
  const escolha = opcoes.find(o => o.id === escolhida) ?? null;

  async function vincular() {
    if (!escolha) return;
    setSalvando(true);
    const ok = await onVincular(escolha.iniciativa, escolha.kr);
    setSalvando(false);
    if (ok) onClose();
  }

  const titulo = alvo.tipo === 'kr'
    ? `Vincular iniciativa ao ${alvo.rotulo}`
    : 'Escolher o KR que a iniciativa move';
  const subtitulo = alvo.tipo === 'kr'
    ? alvo.kr.titulo || 'KR sem título'
    : alvo.iniciativa.nome || 'Iniciativa sem nome';

  return (
    <ModalShell
      titulo={titulo}
      subtitulo={subtitulo}
      onClose={onClose}
      busy={salvando}
      error={erro}
      rodape={
        <div className="modal-footer-actions">
          <button className="btn btn-ghost modal-cancelar" onClick={onClose}>Cancelar</button>
          <button className="btn modal-btn-save" disabled={!escolha || salvando} onClick={() => { void vincular(); }}>
            {salvando ? 'Vinculando…' : 'Vincular'}
          </button>
        </div>
      }
    >
      <div className="form-campo">
        <label className="modal-field-label" htmlFor={idBusca}>
          {alvo.tipo === 'kr' ? 'Buscar iniciativa' : 'Buscar KR ou objetivo'}
        </label>
        <input
          id={idBusca}
          className="modal-input"
          type="search"
          value={busca}
          onChange={e => setBusca(e.target.value)}
        />
      </div>

      {visiveis.length === 0 ? (
        <p className="campo-ajuda">
          {opcoes.length === 0
            ? (alvo.tipo === 'kr'
              ? 'Nenhuma iniciativa aberta para vincular.'
              : 'Nenhum KR em objetivo ativo. Defina o KR no Plano antes.')
            : 'Nada com esse nome.'}
        </p>
      ) : (
        <fieldset className="vinculo-kr-lista">
          <legend className="sr-only">{titulo}</legend>
          {visiveis.map(o => (
            <label key={o.id} className="vinculo-kr-opcao" data-escolhida={o.id === escolhida || undefined}>
              <input
                type="radio"
                name="vinculo-kr"
                checked={o.id === escolhida}
                onChange={() => setEscolhida(o.id)}
              />
              <span className="vinculo-kr-texto">
                <span className="vinculo-kr-titulo">{o.titulo}</span>
                <span className="vinculo-kr-apoio">{o.apoio}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {escolha?.muda && (
        <div className="form-aviso" role="status">
          Ao vincular, a iniciativa passa para o objetivo deste KR
          {alvo.tipo === 'kr' ? '' : ` (${escolha.apoio})`}.
        </div>
      )}
    </ModalShell>
  );
}
