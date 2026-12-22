import { useId, useRef, useState, type FormEvent } from 'react';
import { ATALHOS_PRAZO, ROTULO_ATALHO, dataDoAtalho } from '../../lib/prazoAtalhos';
import type { GrupoLista } from './gruposDaLista';
import { useCriarEmLinha } from './criarEmLinha';

/** O Chrome entrega o ano do campo de data aos pedaços ("0002"). */
function dataCompleta(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2000-01-01';
}

/**
 * O formulário curto que o "+ Nova" da faixa abre no topo do grupo: título, prazo
 * por atalho e Enter. Fila, dono e frente vêm do grupo. Depois de criar, o campo
 * limpa e fica aberto com o mesmo prazo — é como se lança uma lista de uma vez. O
 * prazo continua obrigatório: a criação rápida não abre exceção à regra do servidor.
 */
export function NovaTarefaEmLinha({ grupo, onFechar }: { grupo: GrupoLista; onFechar: () => void }) {
  const ctx = useCriarEmLinha();
  const preset = ctx?.presetDoGrupo(grupo) ?? null;
  const [titulo, setTitulo] = useState('');
  const [prazo, setPrazo] = useState('');
  // O que está no campo de data, mesmo pela metade; `prazo` só recebe data inteira.
  const [prazoCampo, setPrazoCampo] = useState('');
  const [dono, setDono] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const tituloRef = useRef<HTMLInputElement>(null);
  const id = useId();

  // O Agora que encheu com a última criação fecha o formulário com ele.
  if (!ctx || !preset) return null;
  const { criar, pessoas } = ctx;
  const pedeDono = preset.dono_id == null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (gravando || !preset) return;
    const limpo = titulo.trim();
    const donoId = preset.dono_id ?? dono;
    const falta = !limpo ? 'Escreva o título.'
      : !prazo ? 'Escolha o prazo.'
        : !donoId ? 'Escolha o dono.'
          : null;
    if (falta) { setErro(falta); return; }
    setGravando(true);
    setErro(null);
    const falha = await criar(preset, limpo, prazo, donoId);
    setGravando(false);
    if (falha) { setErro(falha); return; }
    setTitulo('');
    tituloRef.current?.focus();
  }

  return (
    <form
      className="nova-em-linha"
      aria-label={`Nova tarefa em ${grupo.nome}`}
      onSubmit={e => { void enviar(e); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onFechar(); } }}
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
      <span className="nova-em-linha-prazo" role="group" aria-label="Prazo">
        {ATALHOS_PRAZO.map(a => {
          const data = dataDoAtalho(a);
          return (
            <button
              key={a}
              type="button"
              aria-pressed={prazo === data}
              onClick={() => { setPrazo(data); setPrazoCampo(data); }}
            >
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
      {pedeDono && (
        <select
          className="nova-em-linha-dono"
          aria-label="Dono"
          value={dono}
          onChange={e => setDono(e.target.value)}
        >
          <option value="">Dono…</option>
          {pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      )}
      <button type="submit" className="btn modal-btn-save nova-em-linha-criar" disabled={gravando}>
        {gravando ? 'Criando…' : 'Criar'}
      </button>
      <button type="button" className="nova-em-linha-fechar" onClick={onFechar} aria-label="Fechar a nova tarefa">×</button>
      {erro && <span className="nova-em-linha-erro" role="alert">{erro}</span>}
    </form>
  );
}
