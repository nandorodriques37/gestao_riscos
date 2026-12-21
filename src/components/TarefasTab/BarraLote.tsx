import { useState } from 'react';
import type { Pessoa } from '../../types';
import { FILAS, type Fila } from '../../lib/filaTarefas';
import { ATALHOS_PRAZO, ROTULO_ATALHO, dataDoAtalho } from '../../lib/prazoAtalhos';
import type { AcaoDoLote } from '../../lib/tasksApi';

const ROTULO_FILA: Record<Fila, string> = { agora: 'Agora', proximo: 'Próximo', depois: 'Depois' };

interface BarraLoteProps {
  /** Marcadas que estão na tela (o filtro pode esconder outras). */
  marcadas: number;
  visiveis: number;
  onMarcarTodas: () => void;
  onDesmarcar: () => void;
  onSair: () => void;
  /** Ativas, para "Passar para". */
  pessoas: readonly Pessoa[];
  /** Por que o lote não pode receber a ação (Agora cheio, sem dono), ou nulo. */
  motivoAgora: (acao: { fila: Fila } | { dono_id: string }) => string | null;
  onAplicar: (acao: AcaoDoLote) => void;
  ocupado: boolean;
  erro: string | null;
  aviso: string | null;
}

/**
 * A barra fixa da seleção múltipla: quantas estão marcadas e as quatro ações
 * (fila, dono, prazo, concluir). Cada ação vai inteira ao servidor numa
 * transação (`POST /api/tasks/lote`); a recusa dele aparece aqui, sem gravar
 * nada. "Agora" e as pessoas com o Agora cheio aparecem desabilitados com o
 * motivo, pela mesma conta do servidor (`agoraNoLote`).
 */
export function BarraLote({
  marcadas, visiveis, onMarcarTodas, onDesmarcar, onSair, pessoas, motivoAgora, onAplicar, ocupado, erro, aviso,
}: BarraLoteProps) {
  const [data, setData] = useState('');
  // No celular o prazo dobra atrás de um botão: os atalhos inteiros faziam a
  // barra ocupar quase metade da tela. No desktop o grupo fica sempre à vista.
  const [prazoAberto, setPrazoAberto] = useState(false);
  const vazia = marcadas === 0;
  const travada = vazia || ocupado;
  const dataValida = /^\d{4}-\d{2}-\d{2}$/.test(data) && Number(data.slice(0, 4)) >= 2000;

  return (
    <div className="barra-lote" role="region" aria-label="Ações nas tarefas marcadas">
      <div className="barra-lote-linha">
        <span className="barra-lote-conta" aria-live="polite">
          <strong className="tabular">{marcadas}</strong> {marcadas === 1 ? 'marcada' : 'marcadas'}
        </span>
        {marcadas < visiveis ? (
          <button type="button" className="btn btn-ghost barra-lote-marcar" onClick={onMarcarTodas} disabled={ocupado}>
            Marcar as {visiveis}
          </button>
        ) : (
          <button type="button" className="btn btn-ghost barra-lote-marcar" onClick={onDesmarcar} disabled={ocupado}>Desmarcar</button>
        )}

        <span className="barra-lote-sep" aria-hidden="true" />

        {/* Sem caixa no desktop (display: contents); no celular é a segunda
            linha da barra, em grade. */}
        <span className="barra-lote-grupo">
        <select
          className="select-filter barra-lote-select"
          aria-label="Mover as marcadas para a fila"
          value=""
          disabled={travada}
          onChange={e => { if (e.target.value) onAplicar({ fila: e.target.value as Fila }); }}
        >
          <option value="">Mover para…</option>
          {FILAS.map(f => {
            const motivo = vazia ? null : motivoAgora({ fila: f });
            return (
              <option key={f} value={f} disabled={motivo != null}>
                {ROTULO_FILA[f]}{motivo ? ` — ${motivo}` : ''}
              </option>
            );
          })}
        </select>

        <select
          className="select-filter barra-lote-select"
          aria-label="Passar as marcadas para"
          value=""
          disabled={travada}
          onChange={e => { if (e.target.value) onAplicar({ dono_id: e.target.value }); }}
        >
          <option value="">Passar para…</option>
          {pessoas.map(p => {
            const motivo = vazia ? null : motivoAgora({ dono_id: p.id });
            return (
              <option key={p.id} value={p.id} disabled={motivo != null}>
                {p.nome}{motivo ? ` — ${motivo}` : ''}
              </option>
            );
          })}
        </select>

        <button
          type="button"
          className="btn btn-ghost barra-lote-prazo-toggle"
          aria-expanded={prazoAberto}
          aria-controls="barra-lote-prazo"
          disabled={travada}
          onClick={() => setPrazoAberto(a => !a)}
        >
          Prazo <span className="seta-menu" aria-hidden="true" />
        </button>
        </span>

        <span
          id="barra-lote-prazo"
          className="barra-lote-prazo"
          role="group"
          aria-label="Prazo das marcadas"
          data-aberto={prazoAberto || undefined}
        >
          <span className="barra-lote-rotulo">Prazo</span>
          {ATALHOS_PRAZO.map(a => (
            <button
              key={a}
              type="button"
              className="btn btn-ghost"
              disabled={travada}
              onClick={() => onAplicar({ prazo: dataDoAtalho(a) })}
            >
              {ROTULO_ATALHO[a]}
            </button>
          ))}
          <input
            type="date"
            className="barra-lote-data"
            aria-label="Outra data de prazo"
            value={data}
            disabled={travada}
            onChange={e => setData(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={travada || !dataValida}
            onClick={() => onAplicar({ prazo: data })}
          >
            Definir
          </button>
        </span>

        <button type="button" className="btn btn-navy barra-lote-concluir" disabled={travada} onClick={() => onAplicar({ status: 'Concluída' })}>
          Concluir
        </button>

        <button type="button" className="btn btn-ghost barra-lote-sair" onClick={onSair} aria-label="Sair da seleção">
          Sair
        </button>
      </div>
      {erro ? (
        <p className="barra-lote-msg" data-alerta role="alert">{erro}</p>
      ) : ocupado ? (
        <p className="barra-lote-msg" role="status">Aplicando…</p>
      ) : aviso && (
        <p className="barra-lote-msg" role="status">{aviso}</p>
      )}
    </div>
  );
}
