import { useEffect, useRef, useState } from 'react';
import type { StoredTask, Task } from '../../types';
import { ModalShell } from '../common/ModalShell';
import type { EnrichedTaskRow } from '../../lib/taskRows';
import { formatarData, plural } from '../../lib/portfolioLabels';
import { estaAberta, podeIrParaAgora } from '../../lib/filaTarefas';
import { ROTULO_FILA } from '../../lib/filaRotulos';
import { dataDoAtalho } from '../../lib/prazoAtalhos';
import { hojeISO } from '../../lib/portfolioMetrics';
import { prazoEmSemanas, situacaoDoPrazo } from '../../lib/checkinPrazo';

type Saida = 'concluida' | 'replanejada' | 'passada' | 'mantida';

interface CheckinPrazoModalProps {
  pessoa: string;
  /** Congeladas ao abrir: o polling não pode trocar a tarefa da vez no meio. */
  linhas: EnrichedTaskRow[];
  /** Pessoas para "Passar para", já sem quem conduz. */
  pessoas: readonly { id: string; nome: string }[];
  /** O quadro como está agora; `linhas` é o retrato da abertura. */
  tarefas: readonly StoredTask[];
  onGravar: (id: string, patch: Partial<Task>) => Promise<boolean>;
  /** A mensagem do servidor (a mais recente) quando uma gravação é recusada. */
  erroDoServidor: string | null;
  onTerminar: () => void;
  onClose: () => void;
}

const ROTULO_SAIDA: Record<Saida, [string, string]> = {
  concluida: ['concluída', 'concluídas'],
  replanejada: ['replanejada', 'replanejadas'],
  passada: ['passada adiante', 'passadas adiante'],
  mantida: ['mantida', 'mantidas'],
};

/** O que se decidiu numa tarefa, e o que ela tinha antes nos campos mexidos. */
interface Decisao {
  saida: Saida;
  /** "replanejada para 30/12/26", para quem volta a ela. */
  texto: string;
  desfaz: Partial<Task>;
  /** O que ela gravou: só se desfaz o que ninguém mexeu depois. */
  gravou: Partial<Task>;
}

/** Os campos que voltam ao que eram, tirando os que outra pessoa já mudou. */
function restauracao(d: Decisao | undefined, atual: StoredTask | undefined): Partial<Task> {
  if (!d) return {};
  return Object.fromEntries(Object.entries(d.desfaz)
    .filter(([k]) => !atual || atual[k as keyof Task] === d.gravou[k as keyof Task]));
}

/**
 * Uma tarefa por vez: novo prazo, ou resolver. A recusa do servidor (Agora cheio
 * de quem recebe, conflito) fica na tarefa da vez, com a mensagem dele: pular
 * para a próxima esconderia a que não gravou.
 *
 * "Anterior" volta sem desfazer nada. Escolher de novo SUBSTITUI a decisão: os
 * campos que ela mexeu voltam ao que eram na abertura, no mesmo pedido.
 */
export function CheckinPrazoModal({
  pessoa, linhas, pessoas, tarefas, onGravar, erroDoServidor, onTerminar, onClose,
}: CheckinPrazoModalProps) {
  const [i, setI] = useState(0);
  const [decisoes, setDecisoes] = useState<Readonly<Record<number, Decisao>>>({});
  const [para, setPara] = useState('');
  const [outraData, setOutraData] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const erro = falhou ? (erroDoServidor ?? 'Não gravou. Tente de novo ou escolha outra saída.') : null;

  // Trocada a tarefa, o foco vai para o nome dela: o botão usado pode ter sumido,
  // e o leitor de tela ouve qual é a da vez.
  const foco = useRef<HTMLParagraphElement>(null);
  const anterior = useRef(0);
  useEffect(() => {
    if (anterior.current === i) return;
    anterior.current = i;
    foco.current?.focus();
  }, [i]);

  const fim = i >= linhas.length;
  const row = fim ? null : linhas[i];
  const decisao = decisoes[i];

  function irPara(n: number) {
    setPara('');
    setOutraData(null);
    setFalhou(false);
    setI(n);
  }

  async function decidir(saida: Saida, texto: string, patch: Partial<Task>) {
    if (gravando) return;
    const t = row!.task;
    const atual = tarefas.find(x => x.id === t.id);
    const envio: Partial<Task> = { ...restauracao(decisao, atual), ...patch };
    // Reaberta ou devolvida, ela pediria de novo a vaga do Agora, e o servidor recusa
    // quando está cheio: volta em Próximo, e a tela diz.
    const semVaga = decisao != null && !('dono_id' in patch) && ('status' in envio || 'dono_id' in envio)
      && atual?.fila === 'agora' && estaAberta({ ...atual, ...envio })
      && !podeIrParaAgora(tarefas, envio.dono_id ?? atual.dono_id, atual).ok;
    if (semVaga) envio.fila = 'proximo';
    if (Object.keys(envio).length > 0) {
      setGravando(true);
      setFalhou(false);
      const ok = await onGravar(t.id, envio);
      setGravando(false);
      // O botão usado ficou desabilitado e perdeu o foco: ele volta à tarefa.
      if (!ok) { setFalhou(true); foco.current?.focus(); return; }
    }
    const desfaz: Partial<Task> = {};
    if ('status' in patch) desfaz.status = t.status;
    if ('prazo' in patch) desfaz.prazo = t.prazo;
    if ('dono_id' in patch) desfaz.dono_id = t.dono_id;
    setDecisoes(prev => ({ ...prev, [i]: { saida, texto: semVaga ? `${texto}, em Próximo (o Agora está cheio)` : texto, desfaz, gravou: patch } }));
    if (i + 1 >= linhas.length) onTerminar();
    irPara(i + 1);
  }

  const replanejar = (prazo: string) => void decidir('replanejada', `replanejada para ${formatarData(prazo)}`, { prazo });
  const voltar = i > 0 && (
    <button type="button" className="btn btn-ghost" disabled={gravando} onClick={() => irPara(i - 1)}>‹ Anterior</button>
  );

  if (fim) {
    const saidas = Object.values(decisoes).map(d => d.saida);
    const contagem = (Object.keys(ROTULO_SAIDA) as Saida[])
      .map(s => [s, saidas.filter(x => x === s).length] as const)
      .filter(([, n]) => n > 0)
      .map(([s, n]) => plural(n, ROTULO_SAIDA[s][0], ROTULO_SAIDA[s][1]));
    return (
      <ModalShell
        titulo={`Check-in de ${pessoa}`}
        subtitulo="Feito."
        onClose={onClose}
        compacto
        rodape={(
          <div className="modal-footer-actions">
            {voltar}
            <button type="button" className="btn modal-btn-save" onClick={onClose}>Fechar</button>
          </div>
        )}
      >
        <p className="checkin-resumo" tabIndex={-1} ref={foco}>
          {saidas.length === 0 ? 'Nada pedia decisão.' : `${contagem.join(', ')}.`}
        </p>
      </ModalShell>
    );
  }

  const t = row!.task;
  const hoje = hojeISO();
  const contexto = t.detalhes?.trim() || t.obs?.trim();
  const aguarda = t.quem_aguarda?.trim();
  const datas = [
    ['Sexta', dataDoAtalho('sexta')],
    ['+1 semana', prazoEmSemanas(1)],
    ['+2 semanas', prazoEmSemanas(2)],
  ] as const;
  // Replanejar para trás deixaria a tarefa atrasada: a data vale de hoje em diante.
  const dataValida = outraData != null && /^\d{4}-\d{2}-\d{2}$/.test(outraData) && outraData >= hoje;

  return (
    <ModalShell
      titulo={`Check-in de ${pessoa}`}
      subtitulo={`Atrasadas, e sem prazo fora do Depois. Uma por vez: ${i + 1} de ${linhas.length}.`}
      onClose={onClose}
      busy={gravando}
      error={erro}
      rodape={(
        <div className="modal-footer-actions checkin-rodape">
          {voltar}
          {decisao && (
            <button type="button" className="btn btn-ghost" disabled={gravando} onClick={() => irPara(i + 1)}>Próxima ›</button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>Parar aqui</button>
        </div>
      )}
    >
      <div className="checkin-tarefa">
        <p className="checkin-titulo" tabIndex={-1} ref={foco}>{t.tarefa || '(sem título)'}</p>
        <p className="checkin-meta">
          <span className="badge" data-badge={row!.atrasada ? 'risco' : 'atencao'}>{situacaoDoPrazo(row!)}</span>
          {t.prazo && <span className="tabular">prazo {formatarData(t.prazo)}</span>}
          <span>{ROTULO_FILA[row!.fila]}</span>
          {t.tipo?.trim() && <span>{t.tipo.trim()}</span>}
          {aguarda && <span>aguarda {aguarda}</span>}
          {row!.vinculo && <span>mitiga “{row!.vinculo.risco || 'risco'}”</span>}
        </p>
        {/* Texto longo rola aqui dentro: as saídas não podem descer da tela. */}
        {contexto && <p className="checkin-contexto" tabIndex={0} role="group" aria-label="Contexto da tarefa">{contexto}</p>}
        {decisao && (
          <p className="checkin-decisao" role="status">
            Ficou <b>{decisao.texto}</b>. Outra escolha substitui esta.
          </p>
        )}
      </div>

      <div className="checkin-bloco" role="group" aria-label="Novo prazo">
        <span className="checkin-rotulo" aria-hidden="true">Novo prazo</span>
        <div className="checkin-acoes">
          {datas.map(([rotulo, data]) => (
            <button key={rotulo} type="button" className="btn btn-ghost" disabled={gravando} onClick={() => replanejar(data)}>
              {rotulo} <span className="tabular checkin-data">{formatarData(data).slice(0, 5)}</span>
            </button>
          ))}
          {outraData == null && (
            <button type="button" className="btn btn-ghost" disabled={gravando} onClick={() => setOutraData('')}>Outra data</button>
          )}
        </div>
        {outraData != null && (
          <div className="checkin-acoes checkin-outra">
            <input
              type="date" className="modal-input" aria-label="Outra data" autoFocus min={hoje} value={outraData}
              onChange={e => setOutraData(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && dataValida) { e.preventDefault(); replanejar(outraData); } }}
            />
            <button type="button" className="btn btn-ghost" disabled={gravando || !dataValida} onClick={() => replanejar(outraData)}>
              Definir
            </button>
          </div>
        )}
      </div>

      <div className="checkin-bloco" role="group" aria-label="Ou resolver">
        <span className="checkin-rotulo" aria-hidden="true">Ou resolver</span>
        <div className="checkin-acoes">
          <button
            type="button" className="btn btn-ghost" disabled={gravando}
            onClick={() => void decidir('concluida', 'concluída', { status: 'Concluída' })}
          >
            Concluir
          </button>
          <select className="select-filter" aria-label="Passar para" value={para} onChange={e => setPara(e.target.value)}>
            <option value="">Passar para…</option>
            {pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          {para && (
            <button
              type="button" className="btn btn-ghost" disabled={gravando}
              onClick={() => void decidir('passada', `passada para ${pessoas.find(p => p.id === para)?.nome ?? 'outra pessoa'}`, { dono_id: para })}
            >
              Passar
            </button>
          )}
          <button type="button" className="btn btn-ghost" disabled={gravando} onClick={() => void decidir('mantida', 'mantida como estava', {})}>
            Manter como está
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
