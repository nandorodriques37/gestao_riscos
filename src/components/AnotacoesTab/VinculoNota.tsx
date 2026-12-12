import { useState } from 'react';
import {
  ROTULO_VINCULO,
  TIPOS_VINCULO,
  alvoDoVinculo,
  alvosDoTipo,
  type AlvoVinculo,
  type TipoVinculo,
  type TipoVinculoNota,
} from '../../lib/vinculoNota';
import { destinoDoVinculo } from './destinoVinculo';

export interface VinculoNotaProps {
  tipo: TipoVinculoNota;
  id: string | null;
  alvos: readonly AlvoVinculo[];
  /** Grava a ligação (`''`/`null` desfaz). Resolve quando o pedido saiu; a tela não espera o servidor. */
  onMudar(tipo: TipoVinculoNota, id: string | null): void;
}

/**
 * Faixa discreta sob o título: "+ ligar a objetivo, iniciativa ou risco".
 * Ligar é opcional — a página que nasce solta continua solta. Ligada, mostra
 * o registro como link e deixa trocar ou desfazer. Registro excluído não some
 * calado: o chip diz "ligação perdida" e oferece desfazer.
 */
export function VinculoNota({ tipo, id, alvos, onMudar }: VinculoNotaProps) {
  const [editando, setEditando] = useState(false);
  const [novoTipo, setNovoTipo] = useState<TipoVinculo>('iniciativa');
  const [novoId, setNovoId] = useState('');

  const alvo = alvoDoVinculo(tipo, id, alvos);
  const ligada = tipo !== '' && !!id;

  function abrir() {
    setNovoTipo(tipo !== '' ? tipo : 'iniciativa');
    setNovoId(id ?? '');
    setEditando(true);
  }

  function ligar() {
    if (!novoId) return;
    onMudar(novoTipo, novoId);
    setEditando(false);
  }

  if (editando) {
    const opcoes = alvosDoTipo(novoTipo, alvos);
    return (
      <div className="nota-vinculo" data-editando="">
        <label className="nota-vinculo-campo">
          <span className="sr-only">Tipo de registro</span>
          <select
            className="modal-input"
            value={novoTipo}
            onChange={e => { setNovoTipo(e.target.value as TipoVinculo); setNovoId(''); }}
          >
            {TIPOS_VINCULO.map(t => <option key={t} value={t}>{ROTULO_VINCULO[t]}</option>)}
          </select>
        </label>
        <label className="nota-vinculo-campo nota-vinculo-registro">
          <span className="sr-only">Registro</span>
          <select className="modal-input" value={novoId} onChange={e => setNovoId(e.target.value)}>
            <option value="">{opcoes.length ? 'Escolha o registro' : `Nenhum ${ROTULO_VINCULO[novoTipo].toLowerCase()} cadastrado`}</option>
            {opcoes.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
          </select>
        </label>
        <button type="button" className="btn modal-btn-save" onClick={ligar} disabled={!novoId}>Ligar</button>
        <button type="button" className="btn btn-ghost" onClick={() => setEditando(false)}>Cancelar</button>
      </div>
    );
  }

  if (!ligada) {
    return (
      <div className="nota-vinculo">
        <button type="button" className="nota-vinculo-ligar" onClick={abrir}>
          + ligar a objetivo, iniciativa ou risco
        </button>
      </div>
    );
  }

  return (
    <div className="nota-vinculo">
      {alvo ? (
        <a className="nota-vinculo-chip" href={destinoDoVinculo(alvo.tipo, alvo.id)} title={`Abrir ${ROTULO_VINCULO[alvo.tipo].toLowerCase()}`}>
          <span className="nota-vinculo-tipo">{ROTULO_VINCULO[alvo.tipo]}</span>
          {alvo.rotulo}
        </a>
      ) : (
        <span className="nota-vinculo-chip" data-perdida="">
          <span className="nota-vinculo-tipo">{ROTULO_VINCULO[tipo]}</span>
          ligação perdida: o registro não existe mais
        </span>
      )}
      <button type="button" className="nota-vinculo-acao" onClick={abrir}>Trocar</button>
      <button type="button" className="nota-vinculo-acao" onClick={() => onMudar('', null)}>Desfazer</button>
    </div>
  );
}
