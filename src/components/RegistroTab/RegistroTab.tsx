import { useMemo, type ReactNode } from 'react';
import type { AcaoRisco, Density, Iniciativa, Objetivo, Pessoa, StoredRiskRecord } from '../../types';
import { useSessionState } from '../../hooks/useSessionState';
import { formatarDataLonga, formatarNota, plural } from '../../lib/portfolioLabels';
import {
  FILTRO_VAZIO, linhasDeRisco, noFiltro, ordenarRiscos, semCampo, temFiltro,
  type ColunaRisco, type Falta, type FiltroRiscos, type LinhaRisco, type OrdemRiscos,
} from '../../lib/linhasDeRisco';
import { Criticidade } from '../common/Criticidade';
import { DensityToggle } from '../common/DensityToggle';
import { EmptyState } from '../common/EmptyState';
import { EstadoTarefa } from '../common/EstadoTarefa';
import { GrupoRecolhivel } from '../common/GrupoRecolhivel';
import { BarraRiscos } from './BarraRiscos';
import type { AbaRisco } from './CaminhoDoRisco';
import { FaltamDadosDosRiscos } from './FaltamDadosDosRiscos';
import { Resposta } from './Resposta';

interface RegistroTabProps {
  idsDoRecorte?: Set<string> | null;
  /** Que elo solto trouxe a pessoa até aqui (`ChaveLacuna`): o título fala dele. */
  recorte?: string | null;
  records: StoredRiskRecord[];
  acoes: AcaoRisco[];
  iniciativas: Iniciativa[];
  objetivos: Objetivo[];
  pessoas: Pessoa[];
  filtro: FiltroRiscos;
  onFiltro: (f: FiltroRiscos) => void;
  onAbrirRisco: (id: string, aba?: AbaRisco) => void;
  /** Só o que falta preencher naquele campo, sem os outros filtros nem o recorte. */
  onVerFalta: (falta: Falta) => void;
  onAddRow: () => void;
  /** O cabeçalho dos três modos, que o `App` monta; daqui vão só os textos. */
  cabecalho: (titulo: ReactNode, subtitulo: string) => ReactNode;
}

/** `dir` é a direção do primeiro clique: o texto começa no A, a nota na maior. */
const COLUNAS: readonly { id: ColunaRisco; rotulo: string; ajuda: string; dir: OrdemRiscos['dir'] }[] = [
  { id: 'risco', rotulo: 'Risco', ajuda: 'Ordenar pelo nome', dir: 'asc' },
  { id: 'criticidade', rotulo: 'Criticidade', ajuda: 'Probabilidade × impacto', dir: 'desc' },
  { id: 'tratamento', rotulo: 'Tratamento', ajuda: 'O estado e o que está sendo feito', dir: 'asc' },
  { id: 'objetivo', rotulo: 'Objetivo', ajuda: 'O objetivo que o tratamento sustenta, pela ação e pela iniciativa', dir: 'asc' },
  { id: 'dono', rotulo: 'Dono', ajuda: 'Quem toca a ação ou, sem ela, o responsável do cadastro', dir: 'asc' },
  { id: 'prioridade', rotulo: 'Prioridade', ajuda: 'Impacto da ação ÷ esforço + gravidade', dir: 'desc' },
];

/** O título fala do que está na tela: o elo que trouxe a pessoa ou, sem ele, o que falta para ordenar. */
function tituloDaTabela(linhas: LinhaRisco[], visiveis: LinhaRisco[], recorte: string | null | undefined): ReactNode {
  const n = visiveis.length;
  if (recorte === 'risco_sem_objetivo') {
    return n === 0 ? 'Nenhum risco tratado sem objetivo' : (
      <><em>{plural(n, 'risco', 'riscos')}</em>{n === 1 ? ' não sustenta' : ' não sustentam'} objetivo nenhum</>
    );
  }
  if (recorte === 'risco_sem_tratamento') {
    const criticos = visiveis.filter(l => l.tier === 'critico').length;
    return n === 0 ? 'Nenhum risco sem tratamento' : (
      <>
        <em>{plural(n, 'risco sem tratamento', 'riscos sem tratamento')}</em>
        {criticos > 0 && `, ${criticos} ${criticos === 1 ? 'deles crítico' : 'deles críticos'}`}
      </>
    );
  }
  const total = linhas.length;
  if (total === 0) return 'Registro de riscos e ações';
  const semNota = linhas.filter(l => semCampo(l, 'nota')).length;
  if (semNota === 0) return total === 1 ? '1 risco mapeado, com nota' : `${total} riscos mapeados, todos com nota`;
  if (total === 1) return 'O único risco mapeado ainda está sem nota';
  return `${semNota} dos ${total} riscos ainda ${semNota === 1 ? 'está' : 'estão'} sem nota`;
}

/**
 * O registro de riscos, uma linha por risco: só o que se usa para decidir. O
 * resto do cadastro continua inteiro no formulário (o clique na linha) e no CSV.
 */
export function RegistroTab({
  records, acoes, iniciativas, objetivos, pessoas, filtro, onFiltro, onAbrirRisco, onVerFalta, onAddRow,
  cabecalho, idsDoRecorte, recorte,
}: RegistroTabProps) {
  const [ordem, setOrdem] = useSessionState<OrdemRiscos>('riscos.ordemTabela', { coluna: 'criticidade', dir: 'desc' });
  const [densidade, setDensidade] = useSessionState<Density>('riscos.densidade', 'comfortable');
  const [brancasAbertas, setBrancasAbertas] = useSessionState('riscos.brancas', false);

  const linhas = useMemo(
    () => linhasDeRisco(records, acoes, iniciativas, objetivos, pessoas),
    [records, acoes, iniciativas, objetivos, pessoas],
  );
  // O recorte do Painel vale sozinho: ele já é a lista que a pessoa pediu.
  const visiveis = useMemo(
    () => ordenarRiscos(linhas.filter(l => (idsDoRecorte ? idsDoRecorte.has(l.risco.id) : noFiltro(l, filtro))), ordem),
    [linhas, idsDoRecorte, filtro, ordem],
  );
  const total = linhas.length;
  // A linha sem descrição não é risco, mas várias guardam ação de verdade: sem
  // lugar para elas, ninguém escreveria a ameaça que falta nem limparia a sobra.
  const brancas = useMemo(() => records.filter(r => !r.risco.trim()).map(r => ({
    r, acao: acoes.find(a => a.risco_id === r.id && a.status !== 'cancelada'),
  })), [records, acoes]);
  const comAcao = brancas.filter(b => b.acao).length;
  const mostraBrancas = brancas.length > 0 && !idsDoRecorte && (total === 0 || !temFiltro(filtro));

  const ordenarPor = (id: ColunaRisco) => setOrdem({ coluna: id, dir: COLUNAS.find(c => c.id === id)!.dir });

  return (
    <div className="tab-page-lg">
      {cabecalho(
        tituloDaTabela(linhas, visiveis, idsDoRecorte ? recorte : null),
        !idsDoRecorte && linhas.some(l => semCampo(l, 'nota'))
          ? 'Sem probabilidade e impacto, o risco não entra na ordem.'
          : 'A criticidade é probabilidade × impacto, de 1 a 25.',
      )}

      {total === 0 && (
        <EmptyState
          message="Nenhum risco mapeado"
          hint="O risco é o primeiro elo da cadeia. Com ele cadastrado, o Painel passa a mostrar o que ainda está solto."
          action={{ label: '+ Novo risco', onClick: onAddRow }}
        />
      )}
      {(total > 0 || mostraBrancas) && (
        <div className="rol-pagina" data-densidade={densidade}>
          {total > 0 && !idsDoRecorte && (
            <BarraRiscos
              linhas={linhas} filtro={filtro} onFiltro={onFiltro}
              extra={(
                <>
                  <div className="tabela-riscos-linhas">Linhas<DensityToggle density={densidade} onChange={setDensidade} /></div>
                  {/* Só onde o cabeçalho das colunas já não dá conta da ordem. */}
                  <label className="tabela-riscos-ordem">
                    Ordem
                    <select className="select-filter" value={ordem.coluna} onChange={e => ordenarPor(e.target.value as ColunaRisco)}>
                      {COLUNAS.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
                    </select>
                  </label>
                </>
              )}
            />
          )}
          <section className="card rol links-curtos tabela-riscos" aria-label="Registro de riscos">
            {total > 0 && (
              <table>
                <thead>
                  <tr>
                    {COLUNAS.map(c => {
                      const ativa = ordem.coluna === c.id;
                      return (
                        <th key={c.id} scope="col" data-col={c.id} aria-sort={ativa ? (ordem.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                          <button
                            type="button" title={c.ajuda}
                            onClick={() => (ativa ? setOrdem({ coluna: c.id, dir: ordem.dir === 'asc' ? 'desc' : 'asc' }) : ordenarPor(c.id))}
                          >
                            {c.rotulo}
                            {ativa && <span aria-hidden="true">{ordem.dir === 'asc' ? ' ▲' : ' ▼'}</span>}
                          </button>
                          {c.id === 'risco' && (
                            <span className="tabela-riscos-conta" role="status"> · {visiveis.length === total ? total : `${visiveis.length} de ${total}`}</span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>{visiveis.map(l => <Linha key={l.risco.id} linha={l} onAbrirRisco={onAbrirRisco} />)}</tbody>
              </table>
            )}
            {total > 0 && visiveis.length === 0 && (idsDoRecorte
              ? <EmptyState message="Nada solto neste elo" hint="Todos os riscos que estavam aqui já foram resolvidos." />
              : (
                <EmptyState
                  message="Nenhum risco com esses filtros" hint="Limpe a busca ou escolha outro estado."
                  action={{ label: 'Limpar filtros', onClick: () => onFiltro(FILTRO_VAZIO) }}
                />
              ))}
            {mostraBrancas && (
              <GrupoRecolhivel
                titulo="Linhas sem descrição" n={brancas.length} unidade={['linha', 'linhas']} cor="petroleo"
                direita={(
                  <span>
                    não contam como risco{comAcao > 0 && `; ${comAcao} ${comAcao === 1 ? 'tem' : 'têm'} ação sem a ameaça escrita`}
                  </span>
                )}
                aberto={total === 0 || brancasAbertas}
                onAlternar={total === 0 ? undefined : () => setBrancasAbertas(!brancasAbertas)}
              >
                <ul className="rol-lista">
                  {brancas.map(({ r, acao }) => (
                    <li key={r.id} className="tabela-riscos-branca">
                      <div>{acao?.descricao ?? 'Linha em branco'}<small>{[r.area, r.rotina].filter(Boolean).join(' · ')}</small></div>
                      <button type="button" className="btn btn-ghost" onClick={() => onAbrirRisco(r.id, 'resumo')}>Descrever a ameaça</button>
                    </li>
                  ))}
                </ul>
              </GrupoRecolhivel>
            )}
          </section>
          {total > 0 && <FaltamDadosDosRiscos linhas={linhas} onVerFalta={onVerFalta} />}
        </div>
      )}
    </div>
  );
}

function Linha({ linha: l, onAbrirRisco }: { linha: LinhaRisco; onAbrirRisco: RegistroTabProps['onAbrirRisco'] }) {
  const r = l.risco;
  const objetivo = l.objetivos.map(o => o.descricao).join(' · ');
  return (
    <tr onClick={e => { if (!(e.target as Element).closest('button')) onAbrirRisco(r.id); }}>
      <td data-col="risco">
        <button type="button" className="rol-abrir" title={l.nome} onClick={() => onAbrirRisco(r.id)}>{l.nome}</button>
        <small>
          {r.area}
          {/* Sai no celular, e leva junto o separador que é dela. */}
          {r.rotina && <span className="tabela-riscos-rotina">{r.area && ' · '}{r.rotina}{!r.area && r.categoria && ' · '}</span>}
          {r.area && r.categoria && ' · '}{r.categoria}
          {r.resposta && r.resposta !== 'Mitigar' && <Resposta valor={r.resposta} />}
        </small>
      </td>
      <td data-col="criticidade">
        {l.score == null ? (
          <button type="button" className="nao-preenchido" onClick={() => onAbrirRisco(r.id, 'resumo')}>dar nota P × I</button>
        ) : (
          <><Criticidade tier={l.tier} valor={l.score} /><small className="tabular">P {r.probab} × I {r.impact}</small></>
        )}
      </td>
      <td data-col="tratamento">
        {l.forma ? <EstadoTarefa estado={l.forma} rotulo={l.tratamento} /> : l.tratamento}
        {r.data_situacao && <small className="tabular">em {formatarDataLonga(r.data_situacao)}</small>}
      </td>
      <td data-col="objetivo" data-vazio={!objetivo || undefined}>
        {objetivo ? <span title={objetivo}>{objetivo}</span> : 'sem objetivo'}
      </td>
      <td data-col="dono">
        {l.dono ?? <button type="button" className="nao-preenchido" onClick={() => onAbrirRisco(r.id, 'tratamento')}>definir</button>}
      </td>
      <td data-col="prioridade">{l.prioridade == null ? '—' : <b className="tabular">{formatarNota(l.prioridade)}</b>}</td>
    </tr>
  );
}
