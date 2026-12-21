import { useId, useRef, useState, type FormEvent } from 'react';
import type { Pessoa } from '../../types';
import { ATALHOS_PRAZO, ROTULO_ATALHO, dataDoAtalho } from '../../lib/prazoAtalhos';

/** Cria e devolve a mensagem de erro, ou nulo quando deu certo. */
export type CriarNaPlanilha = (dados: { titulo: string; prazo: string; donoId: string; frente: string }) => Promise<string | null>;

function dataCompleta(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2000-01-01';
}

/**
 * "+ Nova tarefa" no fim da grade. Título, frente, prazo e dono — os três
 * obrigatórios do servidor, mais a frente, que é a primeira coluna da
 * planilha. Depois de criar, o título limpa e o resto fica: é como se lança
 * uma lista de pendências de uma vez.
 */
export function NovaLinhaPlanilha({ pessoas, autorId, frentes, onCriar }: {
  pessoas: readonly Pessoa[];
  autorId: string | null;
  frentes: string[];
  onCriar: CriarNaPlanilha;
}) {
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [frente, setFrente] = useState('');
  const [prazo, setPrazo] = useState('');
  const [prazoCampo, setPrazoCampo] = useState('');
  const [dono, setDono] = useState(autorId ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const tituloRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const ativas = pessoas.filter(p => p.ativo);

  if (!aberto) {
    return (
      <button type="button" className="nova-em-linha-abrir planilha-nova-abrir" onClick={() => setAberto(true)}>
        + Nova tarefa
      </button>
    );
  }

  function fechar() {
    setAberto(false);
    setErro(null);
    setTitulo('');
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (gravando) return;
    const limpo = titulo.trim();
    const falta = !limpo ? 'Escreva o título.'
      : !prazo ? 'Escolha o prazo.'
        : !dono ? 'Escolha o dono.'
          : null;
    if (falta) { setErro(falta); return; }
    setGravando(true);
    setErro(null);
    const falha = await onCriar({ titulo: limpo, prazo, donoId: dono, frente: frente.trim() });
    setGravando(false);
    if (falha) { setErro(falha); return; }
    setTitulo('');
    tituloRef.current?.focus();
  }

  return (
    <form
      className="nova-em-linha planilha-nova"
      aria-label="Nova tarefa na planilha"
      onSubmit={e => { void enviar(e); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } }}
    >
      <label className="sr-only" htmlFor={`${id}-titulo`}>Título da nova tarefa</label>
      <input
        id={`${id}-titulo`}
        ref={tituloRef}
        className="nova-em-linha-titulo"
        value={titulo}
        onChange={e => setTitulo(e.target.value)}
        placeholder="Título e Enter"
        disabled={gravando}
        autoFocus
      />
      <label className="sr-only" htmlFor={`${id}-frente`}>Frente</label>
      <input
        id={`${id}-frente`}
        className="nova-em-linha-dono planilha-nova-frente"
        value={frente}
        onChange={e => setFrente(e.target.value)}
        placeholder="Frente"
        list={`${id}-frentes`}
        disabled={gravando}
      />
      <datalist id={`${id}-frentes`}>
        {frentes.map(f => <option key={f} value={f} />)}
      </datalist>
      <span className="nova-em-linha-prazo" role="group" aria-label="Prazo">
        {ATALHOS_PRAZO.map(a => {
          const data = dataDoAtalho(a);
          return (
            <button key={a} type="button" aria-pressed={prazo === data} onClick={() => { setPrazo(data); setPrazoCampo(data); }}>
              {ROTULO_ATALHO[a]}
            </button>
          );
        })}
        <label className="sr-only" htmlFor={`${id}-prazo`}>Prazo</label>
        <input
          id={`${id}-prazo`}
          type="date"
          className="nova-em-linha-data"
          value={prazoCampo}
          onChange={e => {
            setPrazoCampo(e.target.value);
            setPrazo(dataCompleta(e.target.value) ? e.target.value : '');
          }}
        />
      </span>
      <select className="nova-em-linha-dono" aria-label="Dono" value={dono} onChange={e => setDono(e.target.value)}>
        <option value="">Dono…</option>
        {ativas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      <button type="submit" className="btn modal-btn-save nova-em-linha-criar" disabled={gravando}>
        {gravando ? 'Criando…' : 'Criar'}
      </button>
      <button type="button" className="nova-em-linha-fechar" onClick={fechar} aria-label="Fechar a nova tarefa">×</button>
      {erro && <span className="nova-em-linha-erro" role="alert">{erro}</span>}
    </form>
  );
}
