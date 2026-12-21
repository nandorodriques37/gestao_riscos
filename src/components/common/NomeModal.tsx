import { useId, useState } from 'react';
import { ModalShell } from './ModalShell';

interface NomeModalProps {
  /** O nome gravado neste navegador; vazio quando ninguém disse ainda. */
  nome: string;
  onSalvar: (nome: string) => void;
  onClose: () => void;
}

/**
 * Quem está usando o app. O nome vai junto de cada gravação e aparece no
 * histórico. Não autentica ninguém — e o texto diz isso, para ninguém
 * confundir a trilha com controle de acesso.
 */
export function NomeModal({ nome, onSalvar, onClose }: NomeModalProps) {
  const [valor, setValor] = useState(nome);
  const id = useId();
  const limpo = valor.trim();

  return (
    <ModalShell
      titulo="Quem é você?"
      onClose={onClose}
      compacto
      rodape={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Agora não</button>
          <button type="submit" form={id} className="btn btn-navy" disabled={limpo === nome}>Salvar nome</button>
        </>
      )}
    >
      <form id={id} onSubmit={e => { e.preventDefault(); if (limpo !== nome) onSalvar(limpo); }}>
        <div className="form-campo">
          <label className="modal-field-label" htmlFor={`${id}-nome`}>Seu nome</label>
          <input
            id={`${id}-nome`}
            className="modal-input"
            type="text"
            autoComplete="name"
            autoFocus
            maxLength={80}
            value={valor}
            onChange={e => setValor(e.target.value)}
          />
          <div className="campo-ajuda">
            {nome && !limpo
              ? 'Sem nome, as suas alterações entram no histórico como "não identificado".'
              : 'Aparece no histórico de quem alterou o quê. Não é login: qualquer pessoa com acesso ao app pode digitar qualquer nome.'}
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
