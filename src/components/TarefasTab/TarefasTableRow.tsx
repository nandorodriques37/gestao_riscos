import type { EnrichedTaskRow } from '../../lib/taskRows';
import { initials } from '../../lib/taskRows';
import { AnexosBadge } from './AnexosBadge';
import { VinculoChip } from './VinculoChip';
import { PrazoCell } from './PrazoCell';
import { DefinirPrazo, type AoDefinirPrazo } from './DefinirPrazo';
import { DeclararDono, FilaSelect, ParadoNaFila, SinaisChips, type AoDeclararDono, type AoMudarFila } from './FilaControles';
import { GlifoEstadoTarefa } from '../common/EstadoTarefa';
import { estadoDaLinha } from './estadoDaLinha';
import type { Pessoa } from '../../types';
import { memo, useMemo } from 'react';
import { trechoDaBusca } from '../../lib/trechoBusca';
import { useSelecao } from './selecao';
import { MarcarTarefa } from './MarcarTarefa';

interface TarefasTableRowProps {
  row: EnrichedTaskRow;
  onOpen: (idx: number) => void;
  onToggleConcluida: (idx: number) => void;
  /** Agrupada por responsável, a coluna sai: o cabeçalho do grupo já diz quem é. */
  semResponsavel?: boolean;
  /** Troca de fila na própria linha. */
  onFila: AoMudarFila;
  /** "Declarar dono" para a tarefa aberta sem dono, e as fichas que ele oferece. */
  onDono: AoDeclararDono;
  /** "definir prazo →" na célula vazia. */
  onPrazo: AoDefinirPrazo;
  pessoas: readonly Pessoa[];
  /** Busca vigente: quando o termo não está no título, a linha mostra de onde veio. */
  busca?: string;
}

/**
 * Memo: digitar na busca re-renderizava as 180 linhas a cada tecla. A linha
 * (`EnrichedTaskRow`) só muda quando a tarefa muda, e quem chama passa
 * handlers estáveis (`TarefasTable`).
 */
export const TarefasTableRow = memo(function TarefasTableRow({
  row, onOpen, onToggleConcluida, semResponsavel = false, onFila, onDono, onPrazo, pessoas, busca = '',
}: TarefasTableRowProps) {
  const { task: t, normSt, idx, vinculo, dono, atrasada, sinais, venceEmDias } = row;
  const concluida = normSt === 'Concluída';
  const encerrada = concluida || normSt === 'Cancelada';
  const semDonoAberta = !t.dono_id && !encerrada;
  const rotina = !!vinculo?.rotina;
  const titulo = t.tarefa || 'sem título';
  const detalhe = t.detalhes?.trim();
  const estado = estadoDaLinha(row);
  const trecho = useMemo(() => trechoDaBusca(busca, t.tarefa, [
    { rotulo: 'Detalhes', texto: t.detalhes },
    { rotulo: 'Observações', texto: t.obs },
    { rotulo: 'Risco', texto: vinculo?.risco },
    { rotulo: 'Iniciativa', texto: vinculo?.iniciativa },
    { rotulo: 'Responsável', texto: dono },
    { rotulo: 'Tipo', texto: t.tipo },
    { rotulo: 'Quem aguarda', texto: t.quem_aguarda },
    { rotulo: 'Origem', texto: t.origem },
  ]), [busca, t.tarefa, t.detalhes, t.obs, vinculo?.risco, vinculo?.iniciativa, dono, t.tipo, t.quem_aguarda, t.origem]);
  const aguarda = t.quem_aguarda?.trim();

  // Os controles da linha são dela: o clique não sobe para o <tr>, que abriria
  // o modal por cima da troca de fila ou do prazo.
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();
  // Selecionando, o clique na linha marca em vez de abrir; o título continua
  // sendo o botão de editar.
  const selecao = useSelecao();
  const marcada = selecao.ativa && selecao.marcadas.has(t.id);

  return (
    // O <tr> não é mais `role="button"`: um botão com select, botão e campo de
    // data dentro é um controle que o leitor de tela não sabe anunciar. O
    // título é o botão de editar (teclado e leitor de tela); o clique em
    // qualquer ponto da linha continua abrindo, para quem usa mouse.
    <tr
      onClick={e => (selecao.ativa ? selecao.alternar(t.id, e.shiftKey) : onOpen(idx))}
      data-marcada={marcada || undefined}
      data-tier={sinais.includes('risco_critico') ? 'critico' : undefined}
      data-tarefa-id={t.id}
      data-encerrada={encerrada || undefined}
    >
      {/* Acento à esquerda só quando a linha mitiga risco crítico — a cor é
          sinal, não decoração. */}
      <td className="linha-acento center">
        {/* O glifo diz o estado de HOJE; o clique conclui (ou reabre). */}
        {selecao.ativa ? <MarcarTarefa id={t.id} titulo={titulo} /> : (
        <button
          type="button"
          className="done-btn"
          data-estado={estado}
          onClick={e => { parar(e); onToggleConcluida(idx); }}
          onKeyDown={parar}
          aria-pressed={concluida}
          aria-label={concluida ? `Reabrir tarefa: ${titulo}` : `Concluir tarefa: ${titulo}`}
          title={concluida ? 'Concluída — clique para reabrir' : `${normSt} — clique para concluir`}
        >
          <GlifoEstadoTarefa estado={estado} />
          <span className="sr-only">{normSt}</span>
        </button>
        )}
      </td>
      <td className="tarefa-cell">
        {t.tipo && <span className="tarefa-sobrelinha" title={t.tipo}>{t.tipo}</span>}
        {/* Envelope próprio porque a <td> não pode virar flex: no Compacto o
            título, o selo e o chip do risco dividem UMA linha (table.css). */}
        <div className="tarefa-cell-corpo">
          <button
            type="button"
            className="tarefa-titulo"
            onClick={e => { parar(e); onOpen(idx); }}
            onKeyDown={parar}
            aria-label={`Editar tarefa: ${titulo}`}
            title={t.tarefa}
          >
            <span className="clamp-2">{t.tarefa || '(sem título)'}</span>
          </button>
          <AnexosBadge quantidade={t.anexos?.length ?? 0} />
          {vinculo && <VinculoChip vinculo={vinculo} />}
          <SinaisChips row={row} />
          {semResponsavel && <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />}
        </div>
        {/* Quem espera a entrega — o que se cobra antes de qualquer detalhe. */}
        {aguarda && !encerrada && (
          <span className="tarefa-aguarda" title={`Quem aguarda: ${aguarda}`}>
            <span className="tarefa-aguarda-rotulo">Aguarda</span> {aguarda}
          </span>
        )}
        {/* A busca casou fora do título: a linha diz onde, com o termo marcado.
            Senão, a primeira linha dos Detalhes. */}
        {trecho ? (
          <span className="tarefa-detalhe tarefa-trecho">
            <span className="tarefa-trecho-rotulo">{trecho.rotulo}:</span>{' '}
            {trecho.antes}<mark>{trecho.achado}</mark>{trecho.depois}
          </span>
        ) : detalhe && <span className="tarefa-detalhe" title={detalhe}>{detalhe}</span>}
      </td>
      <td>
        <FilaSelect row={row} onFila={onFila} />
        <ParadoNaFila row={row} />
      </td>
      <td>
        {!t.prazo && !rotina && !encerrada
          ? <DefinirPrazo idx={idx} titulo={titulo} onPrazo={onPrazo} />
          : <PrazoCell prazo={t.prazo} atrasada={atrasada} rotina={rotina} venceEm={venceEmDias} />}
      </td>
      {!semResponsavel && (
        <td title={semDonoAberta && dono ? `Sem dono declarado — o texto antigo dizia "${dono}"` : dono}>
          <div className="owner-cell">
            {/* Aberta sem dono_id: só "Declarar dono". O nome do texto antigo
                ao lado espremia o select e sobrava um avatar sem nome. */}
            {dono && !semDonoAberta ? (
              <>
                <span className="owner-avatar" aria-hidden="true">{initials(dono)}</span>
                <span className="owner-name">{dono}</span>
              </>
            ) : !semDonoAberta && '—'}
            <DeclararDono row={row} pessoas={pessoas} onDono={onDono} />
          </div>
        </td>
      )}
    </tr>
  );
});
