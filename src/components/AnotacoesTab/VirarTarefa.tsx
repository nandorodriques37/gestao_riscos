import { useState } from 'react';
import { ModalShell } from '../common/ModalShell';
import { CampoRef, CampoSelect, CampoTexto } from '../common/Campo';
import { FILAS, type Fila } from '../../lib/filaTarefas';
import {
  FILA_PADRAO,
  ROTULO_FILA,
  montarTarefa,
  tituloDaTarefa,
  validarPedido,
  type ErrosPedido,
} from '../../lib/tarefaDeNota';
import type { Pessoa, StoredTask } from '../../types';

export interface VirarTarefaProps {
  /** O texto do item, que vira o título da tarefa. */
  texto: string;
  /** Pessoas ativas, em ordem de nome. */
  pessoas: readonly Pessoa[];
  /** `POST /api/tasks`; rejeita com a mensagem do servidor. */
  criar(dados: ReturnType<typeof montarTarefa>): Promise<StoredTask>;
  /** A tarefa existe no servidor: quem chamou põe o chip no item. */
  onCriada(tarefa: StoredTask, dono: Pessoa): void;
  onFechar(): void;
}

/**
 * "Virar tarefa": dono e prazo obrigatórios, fila com Próximo de padrão.
 * É uma pergunta curta sobre o item, não um formulário de tarefa — o resto
 * (detalhes, risco, anexos) se completa na aba Tarefas.
 *
 * Recusa do servidor (Agora cheio, tarefa sem dono) aparece com o texto dele,
 * o formulário continua como estava e NENHUM chip é criado: o chip só existe
 * se a tarefa existe.
 */
export function VirarTarefa({ texto, pessoas, criar, onCriada, onFechar }: VirarTarefaProps) {
  const [donoId, setDonoId] = useState<string | null>(null);
  const [prazo, setPrazo] = useState('');
  const [fila, setFila] = useState<Fila>(FILA_PADRAO);
  const [erros, setErros] = useState<ErrosPedido>({});
  const [recusa, setRecusa] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  async function confirmar() {
    const achados = validarPedido({ donoId: donoId ?? '', prazo, fila });
    setErros(achados);
    if (Object.keys(achados).length > 0) return;
    const dono = pessoas.find(p => p.id === donoId);
    if (!dono) { setErros({ dono: 'Escolha quem responde por ela.' }); return; }
    setCriando(true);
    setRecusa(null);
    try {
      const tarefa = await criar(montarTarefa({ texto, donoId: dono.id, prazo, fila }));
      onCriada(tarefa, dono);
    } catch (err) {
      setRecusa(err instanceof Error && err.message ? err.message : 'Não foi possível criar a tarefa. Tente de novo.');
      setCriando(false);
    }
  }

  return (
    <ModalShell
      titulo="Virar tarefa"
      subtitulo={tituloDaTarefa(texto)}
      compacto
      busy={criando}
      error={recusa}
      onClose={onFechar}
      rodape={
        <div className="modal-footer-actions">
          <button type="button" className="btn btn-ghost modal-cancelar" onClick={onFechar}>Cancelar</button>
          <button type="button" className="btn modal-btn-save" onClick={() => { void confirmar(); }} disabled={criando}>
            {criando ? 'Criando…' : 'Criar tarefa'}
          </button>
        </div>
      }
    >
      <CampoRef
        label="Dono"
        valor={donoId}
        onChange={setDonoId}
        opcoes={pessoas.map(p => ({ id: p.id, nome: p.nome }))}
        vazio="Escolha uma pessoa"
        ajuda={erros.dono ? <span role="alert">{erros.dono}</span> : undefined}
      />
      <CampoTexto
        label="Prazo"
        tipo="date"
        valor={prazo}
        onChange={setPrazo}
        ajuda={erros.prazo ? <span role="alert">{erros.prazo}</span> : undefined}
      />
      <CampoSelect<Fila>
        label="Fila"
        valor={fila}
        onChange={setFila}
        opcoes={FILAS}
        rotulo={f => ROTULO_FILA[f]}
        ajuda={erros.fila ? <span role="alert">{erros.fila}</span> : undefined}
      />
    </ModalShell>
  );
}
