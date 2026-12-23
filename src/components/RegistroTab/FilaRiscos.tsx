import { useId, useMemo, useState, type ReactNode } from 'react';
import type { AcaoRisco, Iniciativa, Objetivo, Pessoa, RiskRecord, SituacaoRisco, StoredRiskRecord } from '../../types';
import type { SaveStatus } from '../../hooks/useStoredCollection';
import { formatarDataLonga, nomeRisco, plural, ROTULO_SITUACAO } from '../../lib/portfolioLabels';
import {
  filaDeDecisao, hojeISO, riscosMitigados, GRUPOS_FILA, SITUACOES_FINAIS, type GrupoFila, type RiscoComTratamento,
} from '../../lib/portfolioMetrics';
import { criticosDoGrupo, dicaDaFila, ROTULO_GRUPO, tituloDaFila } from '../../lib/filaRiscosUi';
import {
  FILTRO_VAZIO, linhasDeRisco, noFiltro, porCriticidade, temFiltro, type Falta, type FiltroRiscos, type LinhaRisco,
} from '../../lib/linhasDeRisco';
import { Insight } from '../common/Insight';
import { EmptyState } from '../common/EmptyState';
import type { CorFaixa } from '../common/FaixaGrupo';
import { GrupoRecolhivel } from '../common/GrupoRecolhivel';
import { useConfirmacao } from '../common/Confirmacao';
import { Criticidade } from '../common/Criticidade';
import { EstadoTarefa, GlifoEstadoTarefa, type EstadoDaTarefa } from '../common/EstadoTarefa';
import { BarraRiscos } from './BarraRiscos';
import { CaminhoDoRisco, type AcoesDoCaminho } from './CaminhoDoRisco';
import { FaltamDadosDosRiscos } from './FaltamDadosDosRiscos';

interface FilaRiscosProps extends AcoesDoCaminho {
  records: StoredRiskRecord[];
  acoes: AcaoRisco[];
  iniciativas: Iniciativa[];
  objetivos: Objetivo[];
  pessoas: Pessoa[];
  saveStatus: Record<string, SaveStatus | undefined>;
  filtro: FiltroRiscos;
  onFiltro: (f: FiltroRiscos) => void;
  /** Grava a situação do risco com a versão que a tela leu (409 vira `saveStatus` 'conflict'). */
  onAtualizarRisco: (id: string, patch: Partial<RiskRecord>) => Promise<boolean>;
  /** Leva à Tabela já filtrada pelo campo que falta preencher. */
  onVerFalta: (falta: Falta) => void;
  onIrParaTriagem: () => void;
  onAddRow: () => void;
  /** O cabeçalho dos três modos, que o `App` monta; daqui vão os textos e a faixa. */
  cabecalho: (titulo: ReactNode, subtitulo: string, faixa?: ReactNode) => ReactNode;
  /** Só para o teste fixar o dia. */
  hoje?: string;
}

/** Na faixa da Fila, o "Aceito" explica o que é: conviver foi a decisão. */
const TITULO_FAIXA: Record<GrupoFila, string> = { ...ROTULO_GRUPO, aceito: 'Aceito (convivência declarada)' };

const COR_GRUPO: Record<GrupoFila, CorFaixa> = {
  pronto_fechar: 'iniciativa',
  sem_tratamento: 'alerta',
  em_tratamento: 'risco',
  mitigado: 'objetivo',
  aceito: 'petroleo',
};

/** O mesmo desenho que a linha usa: o grupo se reconhece pela forma, não só pela cor. */
const GLIFO_GRUPO: Record<GrupoFila, EstadoDaTarefa> = {
  pronto_fechar: 'concluida', sem_tratamento: 'atrasada', em_tratamento: 'em_andamento', mitigado: 'concluida', aceito: 'a_fazer',
};

/** Quantas linhas cada grupo mostra antes do "ver todos". */
const LINHAS_VISIVEIS = 5;
/** Os dois grupos que pedem decisão agora abrem expandidos; o resto é consulta. */
const ABERTOS_DE_INICIO: readonly GrupoFila[] = ['pronto_fechar', 'sem_tratamento'];

const mais = <T,>(conjunto: ReadonlySet<T>, item: T) => new Set(conjunto).add(item);

/** O que acabou de acontecer: o texto pronto, ou o risco que não gravou (`antes` diz onde a fila parou). */
type Aviso = { texto: string } | { falhouEm: string; antes?: string };

/**
 * A Fila de decisão: cada risco mapeado no seu estado, com a ação que falta. A
 * linha aberta mostra o caminho — o que foi feito e que objetivo isso protege —,
 * e é ali que se declara a situação: o sistema prova que o tratamento terminou,
 * quem diz que a ameaça caiu é quem cuida do risco.
 */
export function FilaRiscos({
  records, acoes, iniciativas, objetivos, pessoas, saveStatus, filtro, onFiltro, onAtualizarRisco,
  onVerFalta, onIrParaTriagem, onAddRow, cabecalho, hoje, ...caminho
}: FilaRiscosProps) {
  const { onAbrirRisco } = caminho;
  const [confirmar, dialogo] = useConfirmacao();
  const [expandidos, setExpandidos] = useState<ReadonlySet<GrupoFila>>(() => new Set(ABERTOS_DE_INICIO));
  const [todos, setTodos] = useState<ReadonlySet<GrupoFila>>(() => new Set());
  const [aberta, setAberta] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const base = useId();

  const dia = hoje ?? hojeISO();
  const ano = Number(dia.slice(0, 4));
  const fila = useMemo(() => filaDeDecisao(records, acoes, iniciativas), [records, acoes, iniciativas]);
  const linhas = useMemo(
    () => linhasDeRisco(records, acoes, iniciativas, objetivos, pessoas).sort(porCriticidade),
    [records, acoes, iniciativas, objetivos, pessoas],
  );
  const naFila = useMemo(() => linhas.filter(l => l.grupo != null), [linhas]);
  const visiveis = useMemo(() => naFila.filter(l => noFiltro(l, filtro)), [naFila, filtro]);
  const filtrando = temFiltro(filtro);
  const prontos = fila.grupos.pronto_fechar;
  const dica = dicaDaFila(fila);
  // Plano que só existe no texto do registro: a Triagem ainda não o trouxe para cá.
  const semExtrair = acoes.length === 0 ? naFila.filter(l => l.risco.acoes.trim() !== '').length : 0;

  function mensagemDeFalha(id: string): string {
    return saveStatus[id] === 'conflict'
      ? 'Outra pessoa editou este risco. A versão dela já está na tela: confira e declare de novo.'
      : 'Não foi possível salvar. Tente de novo.';
  }
  const gravarMitigado = (r: { id: string }) => onAtualizarRisco(r.id, { situacao: 'mitigado', data_situacao: dia });

  async function declarar(t: RiscoComTratamento) {
    setAviso(null);
    const feitas = t.acoes.filter(a => a.status !== 'cancelada');
    const ok = await confirmar({
      titulo: `Declarar "${nomeRisco(t.risco)}" como mitigado?`,
      consequencia: (
        <>
          <p>{feitas.length === 1 ? 'A ação terminou:' : 'As ações terminaram:'}</p>
          <ul className="fila-confirma">{feitas.map(a => <li key={a.id}>{a.descricao}</li>)}</ul>
          <p>Você confirma que a ameaça caiu de fato. O risco sai da fila e passa a contar como mitigado em {ano}, com a data de hoje.</p>
        </>
      ),
      rotuloConfirmar: 'Declarar mitigado',
      perigo: false,
    });
    if (!ok) return;
    setOcupado(true);
    const salvou = await gravarMitigado(t.risco);
    setOcupado(false);
    setAviso(salvou ? { texto: `Mitigado: ${nomeRisco(t.risco)}.` } : { falhouEm: t.risco.id });
  }

  /** Fecha os riscos de que a faixa fala, depois de mostrar quais são. */
  async function fecharTodos(lista: RiscoComTratamento[]) {
    setAviso(null);
    const soCriticos = criticosDoGrupo(lista).length === lista.length;
    const ok = await confirmar({
      titulo: `Fechar ${lista.length} riscos ${soCriticos ? 'críticos ' : ''}como mitigados?`,
      consequencia: (
        <>
          <p>Todos têm o tratamento entregue. Cada um passa a contar como mitigado em {ano}, com a data de hoje:</p>
          <ul className="fila-confirma">
            {lista.map(t => <li key={t.risco.id}>{nomeRisco(t.risco)}</li>)}
          </ul>
        </>
      ),
      rotuloConfirmar: `Declarar ${lista.length} mitigados`,
      perigo: false,
    });
    if (!ok) return;
    setOcupado(true);
    let feitos = 0;
    // Um por vez, cada um com a sua versão: no primeiro 409 a fila para e diz onde.
    for (const t of lista) {
      if (!(await gravarMitigado(t.risco))) break;
      feitos++;
    }
    setOcupado(false);
    const parou = lista[feitos];
    setAviso(parou
      ? { falhouEm: parou.risco.id, antes: `${feitos} de ${lista.length} declarados. Parou em "${nomeRisco(parou.risco)}": ` }
      : { texto: `${feitos} riscos declarados mitigados.` });
  }

  /** O select da linha aberta. A linha pode mudar de grupo ou sair da fila: o aviso diz para onde ela foi. */
  async function declararSituacao(r: StoredRiskRecord, situacao: SituacaoRisco) {
    setAviso(null);
    const salvou = await onAtualizarRisco(r.id, { situacao, data_situacao: situacao === '' ? null : dia });
    const saiu = SITUACOES_FINAIS.has(situacao) && situacao !== 'mitigado';
    setAviso(salvou
      ? { texto: `${situacao ? ROTULO_SITUACAO[situacao] : 'Sem situação'}: ${nomeRisco(r)}.${saiu ? ' Saiu da fila e está no fim da Tabela.' : ''}` }
      : { falhouEm: r.id });
  }

  function alternarGrupo(g: GrupoFila) {
    setExpandidos(prev => { const n = mais(prev, g); if (prev.has(g)) n.delete(g); return n; });
  }

  /** O que a faixa do topo recomenda, com o botão que age sobre os mesmos riscos. */
  function faixaDoTopo(): ReactNode {
    if (semExtrair > 0) {
      return (
        <Insight acao={{ rotulo: 'Ir para a Triagem', onClick: onIrParaTriagem }}>
          extraia {semExtrair === 1 ? 'o plano' : 'os planos'} de ação de <b>{plural(semExtrair, 'risco', 'riscos')}</b> na Triagem;{' '}
          sem isso {semExtrair === 1 ? 'ele aparece' : 'eles aparecem'} sem tratamento.
        </Insight>
      );
    }
    if (!dica) return undefined;
    const { faz, riscos, antes, alvo, depois, botao } = dica;
    const onClick = faz === 'tratar' ? () => onAbrirRisco(riscos[0].risco.id, 'tratamento')
      : () => { void (riscos.length === 1 ? declarar(riscos[0]) : fecharTodos(riscos)); };
    return (
      <Insight acao={{ rotulo: botao, onClick, desabilitada: ocupado }}>
        {antes}<b>{alvo}</b>{depois}
      </Insight>
    );
  }

  /** O que a faixa do grupo resume das linhas dele. */
  function resumo(g: GrupoFila, lista: LinhaRisco[]): ReactNode {
    if (g === 'mitigado') {
      const n = riscosMitigados(lista.map(l => l.risco), ano).length;
      return <span><b className="tabular">{n}</b> em {ano}, {n === 1 ? 'conta' : 'contam'} para o comitê</span>;
    }
    const criticos = lista.filter(l => l.tier === 'critico').length;
    const semNota = lista.filter(l => l.score == null).length;
    if (criticos + semNota === 0) return undefined;
    return (
      <>
        {criticos > 0 && <span><b className="tabular">{criticos}</b> {criticos === 1 ? 'crítico' : 'críticos'}</span>}
        {semNota > 0 && <span><b className="tabular">{semNota}</b> sem nota</span>}
      </>
    );
  }

  /** O próximo passo da linha, conforme o estado dela. */
  function botaoDa(l: LinhaRisco): ReactNode {
    const id = l.risco.id;
    if (l.grupo === 'pronto_fechar') {
      const t = prontos.find(x => x.risco.id === id);
      return t && <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => { void declarar(t); }}>Declarar mitigado</button>;
    }
    if (l.grupo === 'mitigado') return null;
    return (
      <button type="button" className="btn btn-ghost" onClick={() => onAbrirRisco(id, 'tratamento')}>
        {l.grupo === 'sem_tratamento' ? '+ Ação' : 'Abrir plano'}
      </button>
    );
  }

  function linha(l: LinhaRisco) {
    const r = l.risco;
    const id = `${base}-${r.id}`;
    const estaAberta = aberta === r.id;
    const alternar = () => setAberta(estaAberta ? null : r.id);
    const botao = botaoDa(l);
    const naoGravou = saveStatus[r.id] === 'conflict' || saveStatus[r.id] === 'error';
    return (
      <li key={r.id} className="fila-item" data-aberta={estaAberta || undefined}>
        <div className="rol-linha fila-linha" onClick={e => { if (!(e.target as Element).closest('button')) alternar(); }}>
          <button
            type="button" className="fila-seta" aria-label={`O que foi feito: ${l.nome}`}
            aria-expanded={estaAberta} aria-controls={estaAberta ? id : undefined} onClick={alternar}
          >
            {estaAberta ? '▾' : '▸'}
          </button>
          <div className="fila-nome">
            <button type="button" className="rol-abrir" title={l.nome} onClick={() => onAbrirRisco(r.id)}>{l.nome}</button>
            <small>{r.area}{l.dono && <span className="fila-dono-apoio">{r.area && ' · '}{l.dono}</span>}</small>
          </div>
          <div className="fila-crit">
            {l.score == null
              ? <button type="button" className="nao-preenchido" onClick={() => onAbrirRisco(r.id, 'resumo')}>dar nota P × I</button>
              : <Criticidade tier={l.tier} valor={l.score} />}
          </div>
          <div className="fila-trat">{l.forma ? <EstadoTarefa estado={l.forma} rotulo={l.tratamento} /> : l.tratamento}</div>
          <div className="fila-dono">
            {l.dono ?? <button type="button" className="nao-preenchido" onClick={() => onAbrirRisco(r.id, 'tratamento')}>definir</button>}
          </div>
          <div className="fila-acao">
            {botao}
            {l.grupo === 'mitigado' && r.data_situacao && <small className="tabular">em {formatarDataLonga(r.data_situacao)}</small>}
          </div>
        </div>
        {naoGravou && <div className="fila-erro">{mensagemDeFalha(r.id)}</div>}
        {estaAberta && <CaminhoDoRisco linha={l} id={id} botao={botao} onSituacao={s => { void declararSituacao(r, s); }} {...caminho} />}
      </li>
    );
  }

  const vazio = naFila.length === 0;
  const falhou = aviso != null && 'falhouEm' in aviso;

  return (
    <div className="tab-page-lg">
      {cabecalho(
        vazio ? 'Fila de decisão dos riscos' : tituloDaFila(prontos.length),
        prontos.length > 0
          ? 'O plano de ação terminou; falta dizer se a ameaça caiu de fato.'
          : 'Cada risco mapeado no estado em que pede decisão: fechar, tratar ou acompanhar.',
        faixaDoTopo(),
      )}

      {vazio ? (
        <EmptyState
          contexto="Fila de decisão"
          message="Nenhum risco mapeado"
          hint="A fila nasce dos riscos com descrição. Cadastre o primeiro e ele aparece no grupo que pede decisão."
          action={{ label: '+ Novo risco', onClick: onAddRow }}
        />
      ) : (
        <div className="rol-pagina">
          <BarraRiscos linhas={naFila} filtro={filtro} onFiltro={onFiltro} />
          <section className="card rol links-curtos fila-rol" aria-label="Fila de decisão">
            <div className="rol-colunas" aria-hidden="true">
              <span /><span>Risco · área</span><span>Criticidade</span><span>Tratamento</span><span>Dono</span><span />
            </div>
            {GRUPOS_FILA.map(g => {
              const lista = visiveis.filter(l => l.grupo === g);
              if (lista.length === 0) return null;
              const mostra = filtrando || todos.has(g) ? lista : lista.slice(0, LINHAS_VISIVEIS);
              return (
                <GrupoRecolhivel
                  key={g} titulo={TITULO_FAIXA[g]} n={lista.length} unidade={['risco', 'riscos']}
                  cor={COR_GRUPO[g]} icone={<GlifoEstadoTarefa estado={GLIFO_GRUPO[g]} />} direita={resumo(g, lista)}
                  aberto={filtrando || expandidos.has(g)} onAlternar={filtrando ? undefined : () => alternarGrupo(g)}
                >
                  <ul className="rol-lista">{mostra.map(linha)}</ul>
                  {mostra.length < lista.length && (
                    <div className="rol-mais">
                      e mais {lista.length - mostra.length} ·{' '}
                      <button type="button" className="link-ini" aria-label={`ver todos: ${TITULO_FAIXA[g]}`} onClick={() => setTodos(prev => mais(prev, g))}>ver todos</button>
                    </div>
                  )}
                </GrupoRecolhivel>
              );
            })}
            {visiveis.length === 0 && (
              <EmptyState
                message="Nenhum risco com esses filtros" hint="Limpe a busca ou escolha outro estado."
                action={{ label: 'Limpar filtros', onClick: () => onFiltro(FILTRO_VAZIO) }}
              />
            )}
          </section>
          {fila.encerrados > 0 && (
            <p className="fila-encerrados">
              {plural(fila.encerrados, 'risco obsoleto ou descartado fica', 'riscos obsoletos ou descartados ficam')} fora da fila e no fim da Tabela.
            </p>
          )}
          <FaltamDadosDosRiscos linhas={linhas} onVerFalta={onVerFalta} />
        </div>
      )}

      {/* Fixo na base, como em Tarefas: a linha que mudou de grupo some de onde se olhava. */}
      {aviso && (
        <div className="undo-snackbar" data-alerta={falhou || undefined} role={falhou ? 'alert' : 'status'}>
          <span className="undo-snackbar-texto">
            {'texto' in aviso ? aviso.texto : `${aviso.antes ?? ''}${mensagemDeFalha(aviso.falhouEm)}`}
          </span>
          <button type="button" className="undo-snackbar-dismiss" onClick={() => setAviso(null)} aria-label="Fechar aviso">×</button>
        </div>
      )}
      {dialogo}
    </div>
  );
}
