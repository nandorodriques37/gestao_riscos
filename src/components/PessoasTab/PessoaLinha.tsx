import { LIMITE_WIP } from '../../lib/portfolioMetrics';
import type { LinhaPessoa } from '../../lib/pessoasCarga';
import { formatarNota, formatarNumero, plural } from '../../lib/portfolioLabels';
import { VagasAgora } from './VagasAgora';

/** O número é o caminho para as linhas que ele conta; zero não leva a lista nenhuma. */
function Quantas({ n, unidade, ajuda, onVer }: {
  n: number; unidade: readonly [string, string]; ajuda: string; onVer: () => void;
}) {
  // A palavra fica para o leitor de tela e para o celular, onde não há cabeçalho de colunas.
  const texto = <>{n} <span className="pessoa-unidade">{n === 1 ? unidade[0] : unidade[1]}</span></>;
  return n > 0
    ? <button type="button" className="pessoa-numero tabular" title={ajuda} onClick={onVer}>{texto}</button>
    : <span className="pessoa-zero tabular">{texto}</span>;
}

interface PessoaLinhaProps {
  linha: LinhaPessoa;
  /** Os dias que valem a trilha inteira: uma escala só para todas as barras. */
  escala: number;
  onEditar: () => void;
  onDeclararTeto: () => void;
  onVer: (aba: 'iniciativas' | 'tarefas') => void;
}

export function PessoaLinha({ linha: l, escala, onEditar, onDeclararTeto, onVer }: PessoaLinhaProps) {
  const { nome, papel, area, ativo } = l.pessoa;
  const apoio = [
    papel || area,
    l.objetivos > 0 && `responde por ${plural(l.objetivos, 'objetivo', 'objetivos')}`,
    !ativo && 'inativa',
  ].filter(Boolean).join(' · ');
  const parte = (dias: number) => `${(dias / escala) * 100}%`;
  return (
    <li
      className="rol-linha" data-inativo={!ativo || undefined}
      onClick={e => { if (!(e.target as Element).closest('button')) onEditar(); }}
    >
      <div className="pessoa-nome">
        <button type="button" className="rol-abrir" aria-label={`Editar ${nome}`} onClick={onEditar}>{nome}</button>
        {apoio && <small>{apoio}</small>}
      </div>
      <div className="pessoa-iniciativas">
        <Quantas n={l.iniciativas} unidade={['iniciativa', 'iniciativas']} ajuda={`Ver as iniciativas de ${nome}`} onVer={() => onVer('iniciativas')} />
        {l.emExecucao > 0 && (
          <small data-alerta={l.acimaDoLimite || undefined}>{l.emExecucao} em execução{l.acimaDoLimite && `, limite ${LIMITE_WIP}`}</small>
        )}
      </div>
      <div className="pessoa-tarefas">
        <Quantas n={l.tarefas} unidade={['tarefa', 'tarefas']} ajuda={`Ver as tarefas de ${nome}`} onVer={() => onVer('tarefas')} />
      </div>
      <div className="pessoa-agora"><VagasAgora agora={l.agora} nome={nome} /></div>
      <div className="pessoa-carga">
        {l.semCarga != null ? (
          <button type="button" className="nao-preenchido" onClick={() => onVer('iniciativas')}>{l.semCarga}</button>
        ) : l.dias == null && l.teto == null ? (
          <span className="pessoa-zero">—</span>
        ) : (
          <>
            <span className="pessoa-trilha">
              <span className="pessoa-barra" data-acima={l.acimaDoTeto || undefined} style={{ width: parte(l.dias ?? 0) }} />
              {l.teto != null && <span className="pessoa-teto" style={{ left: parte(l.teto) }} />}
            </span>
            <span className="pessoa-dias tabular" data-acima={l.acimaDoTeto || undefined}>
              <b>{formatarNumero(l.dias ?? 0, 1)} d</b>{l.teto != null && ` de ${formatarNota(l.teto)}`}
            </span>
            {l.teto == null && (
              <button type="button" className="nao-preenchido" aria-label={`declarar teto de ${nome}`} onClick={onDeclararTeto}>declarar teto</button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
