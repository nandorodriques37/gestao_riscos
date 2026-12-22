import { useSessionState } from '../../hooks/useSessionState';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Iniciativa, Kr, Marco, StoredRiskRecord } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { computePrioriz, round2 } from '../../lib/calculations';
import { portfolioPorOrigem, iniciativaAtiva, saudeIniciativas, zumbis, hojeISO } from '../../lib/portfolioMetrics';
import { dataPlanoMarco, formaDoMarco, ROTULO_FORMA_MARCO } from '../../lib/marcos';
import { lerAutor } from '../../lib/autor';
import { chaveDoNome } from '../../lib/nomes';
import {
  ROTULO_FONTE, ROTULO_STATUS_INICIATIVA, BADGE_STATUS_INICIATIVA,
  formatarMoeda, formatarData, plural,
} from '../../lib/portfolioLabels';
import { proximoMarco, comecePorAqui } from './iniciativasUi';
import { fimDaIniciativa, iniciativaAberta } from '../../lib/planoKr';
import { ReplanejarModal } from './ReplanejarModal';
import { VinculoKrModal } from '../ObjetivosTab/VinculoKrModal';
import { MarcoQuadrado } from './MarcoQuadrado';
import { MarcoModal } from './MarcoModal';
import './iniciativas.css';
import { OBJETIVO_BALDE, julgar } from '../../lib/portfolioUi';
import { CabecalhoAba } from '../common/CabecalhoAba';
import { EmptyState } from '../common/EmptyState';
import { Kpi, KpiRow } from '../common/Kpi';
import { FaltamDados } from '../common/FaltamDados';
import { FaixaGrupo, type CorFaixa } from '../common/FaixaGrupo';
import { Insight } from '../common/Insight';
import { RecorteContext } from '../common/recorte';
import { faltamDadosDasIniciativas } from '../../lib/faltamDados';
import { useConfirmacao } from '../common/Confirmacao';
import { IniciativaDetalhe } from './IniciativaDetalhe';
import { IniciativaModal } from './IniciativaModal';

interface IniciativasTabProps {
  novoObjetivoId?: string | null;
  onNovaIniciativaFechada?: () => void;
  idsDoRecorte?: Set<string> | null;
  riscos: StoredRiskRecord[];
  pf: UsePortfolio;
  selecionada: string | null;
  onSelecionar: (id: string | null) => void;
  onAbrirRisco: (id: string) => void;
}

type Agrupamento = 'objetivo' | 'origem' | 'dono';

const AGRUPAMENTOS: { chave: Agrupamento; label: string }[] = [
  { chave: 'objetivo', label: 'Por objetivo' },
  { chave: 'origem', label: 'Por origem' },
  { chave: 'dono', label: 'Por responsável' },
];

/**
 * Visões salvas: os recortes que alguém faz toda semana, a um clique. "Todas"
 * é a ausência de visão. Os selects de objetivo, responsável e situação
 * continuam existindo, dobrados atrás de "Filtros" — "Sem dono" mora lá.
 */
type Visao = '' | 'minhas' | 'fim_vencido' | 'paradas' | 'sem_kr' | 'trimestre';
const VISOES: { chave: Exclude<Visao, ''>; label: string; title: string }[] = [
  { chave: 'minhas', label: 'Minhas', title: 'As iniciativas de que você é responsável' },
  { chave: 'fim_vencido', label: 'Fim vencido', title: 'Abertas com o fim planejado já no passado' },
  { chave: 'paradas', label: 'Paradas', title: 'Ativas sem nenhuma mudança há muito tempo — a mesma régua do Painel' },
  { chave: 'sem_kr', label: 'Sem KR', title: 'Abertas que não movem nenhum KR do próprio objetivo' },
  { chave: 'trimestre', label: 'Este trimestre', title: 'Com fim planejado dentro do trimestre corrente' },
];
const VISOES_VALIDAS = new Set<string>(VISOES.map(v => v.chave));

/** Abertas que não movem KR do próprio objetivo — a régua do pino "Vínculo fraco". */
function semKr(i: Iniciativa, krPorId: Map<string, Kr>): boolean {
  if (!iniciativaAberta(i)) return false;
  const kr = i.kr_id ? krPorId.get(i.kr_id) : undefined;
  return !kr || kr.objetivo_id !== i.objetivo_id;
}

/** Aberta com o fim que vale já no passado. */
function fimVencido(i: Iniciativa, hoje: string): boolean {
  const fim = fimDaIniciativa(i);
  return iniciativaAberta(i) && fim != null && fim < hoje;
}

function diasDesde(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/** Primeiro e último dia do trimestre da data, no formato das datas do app. */
function trimestreDe(iso: string): { ini: string; fim: string } {
  const ano = iso.slice(0, 4);
  const mes = Number(iso.slice(5, 7));
  const primeiro = Math.floor((mes - 1) / 3) * 3 + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  // '31' serve de teto inclusivo mesmo nos meses de 30 dias — é comparação de texto.
  return { ini: `${ano}-${pad(primeiro)}-01`, fim: `${ano}-${pad(primeiro + 2)}-31` };
}


export function IniciativasTab({
  riscos, pf, selecionada, onSelecionar, onAbrirRisco, novoObjetivoId, onNovaIniciativaFechada, idsDoRecorte,
}: IniciativasTabProps) {
  const { portfolio, loading, error, clearError, createEntidade, patchEntidade, deleteEntidade, replanejar } = pf;
  const { objetivos, iniciativas, marcos, acoes_risco, pessoas, krs } = portfolio;

  const [agrupamento, setAgrupamento] = useSessionState<Agrupamento>('iniciativas.grupo', 'objetivo');
  const [busca, setBusca] = useSessionState('iniciativas.busca', '');
  const [situacao, setSituacao] = useSessionState('iniciativas.situacao', 'todas');
  const [objetivoFiltro, setObjetivoFiltro] = useSessionState('iniciativas.objetivo', '');
  const [donoFiltro, setDonoFiltro] = useSessionState('iniciativas.dono', '');
  const [ordem, setOrdem] = useSessionState('iniciativas.ordem', 'prioridade');
  const [recolhidos, setRecolhidos] = useSessionState<string[]>('iniciativas.recolhidos', []);
  const [posicao, setPosicao] = useSessionState('iniciativas.posicao', 0);
  const [visaoSalva, setVisao] = useSessionState<Visao>('iniciativas.visao', '');
  // Visão de antes da troca (Em risco, Sem dono) vira Todas, não um filtro invisível.
  const visao: Visao = VISOES_VALIDAS.has(visaoSalva) ? visaoSalva : '';
  const [filtrosAbertos, setFiltrosAbertos] = useSessionState('iniciativas.filtros', false);
  const ultimoAberto = useRef<string | null>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const buscaRef = useRef<HTMLInputElement>(null);

  // "/" leva à busca, como em qualquer lista que se usa todo dia. Só quando a
  // lista está montada e o foco não está num campo — ali a barra é texto.
  useEffect(() => {
    if (selecionada) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable)) return;
      e.preventDefault();
      buscaRef.current?.focus();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecionada]);
  useLayoutEffect(() => {
    if (selecionada) {
      ultimoAberto.current = selecionada;
      window.scrollTo({ top: 0 });
      tituloRef.current?.focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: posicao });
      if (ultimoAberto.current) {
        document.getElementById(`iniciativa-${ultimoAberto.current}`)?.focus({ preventScroll: true });
      }
    }
  }, [selecionada, loading, posicao]);
  function abrir(id: string) { setPosicao(window.scrollY); onSelecionar(id); }
  function limparFiltros() { setBusca(''); setSituacao('todas'); setObjetivoFiltro(''); setDonoFiltro(''); setVisao(''); }
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Iniciativa | null>(null);
  /** As iniciativas do lote aberto; null = modal fechado. */
  const [replanejando, setReplanejando] = useState<Iniciativa[] | null>(null);
  const [escolhendoKr, setEscolhendoKr] = useState<Iniciativa | null>(null);
  /** Marco que abriu o modal pelo "definir data →" da linha. */
  const [marcoSemData, setMarcoSemData] = useState<Marco | null>(null);
  const [confirmar, dialogoConfirmacao] = useConfirmacao();
  const recorte = useContext(RecorteContext);

  const objetivoPorId = useMemo(() => new Map(objetivos.map(o => [o.id, o])), [objetivos]);
  const krPorId = useMemo(() => new Map(krs.map(k => [k.id, k])), [krs]);
  /** "KR 2": a posição do KR dentro do objetivo, na ordem do servidor. */
  const numeroDoKr = useMemo(() => {
    const m = new Map<string, number>();
    for (const k of krs) m.set(k.id, krs.filter(x => x.objetivo_id === k.objetivo_id).indexOf(k) + 1);
    return m;
  }, [krs]);
  const pessoaPorId = useMemo(() => new Map(pessoas.map(p => [p.id, p.nome])), [pessoas]);
  const origem = useMemo(() => portfolioPorOrigem(iniciativas), [iniciativas]);
  const saude = useMemo(() => saudeIniciativas(iniciativas, marcos), [iniciativas, marcos]);

  const atencao = useMemo(() => new Set([...saude.semMarco, ...saude.atrasadas].map(i => i.id)), [saude]);
  // Parada é a mesma régua do Painel (`zumbis`): o título não pode contar uma
  // coisa que o KPI de lá chama de outra.
  const paradas = useMemo(() => zumbis(iniciativas, marcos, new Date()), [iniciativas, marcos]);
  const idsParadas = useMemo(() => new Set(paradas.map(z => z.iniciativa.id)), [paradas]);
  const proximos = useMemo(() => new Map(iniciativas.map(i => [i.id, proximoMarco(marcos, i.id)])), [iniciativas, marcos]);

  /** Marcos de cada iniciativa, na ordem do plano — é o que o stepper desenha. */
  const marcosDe = useMemo(() => {
    const m = new Map<string, Marco[]>();
    for (const x of marcos) {
      if (!x.iniciativa_id) continue;
      const lista = m.get(x.iniciativa_id) ?? [];
      lista.push(x);
      m.set(x.iniciativa_id, lista);
    }
    for (const lista of m.values()) {
      lista.sort((a, b) => (dataPlanoMarco(a) ?? '9999').localeCompare(dataPlanoMarco(b) ?? '9999'));
    }
    return m;
  }, [marcos]);
  const hojeStr = hojeISO();
  const trimestre = trimestreDe(hojeStr);
  // "Minhas" casa o nome do cabeçalho com uma pessoa pela mesma chave que a
  // mesclagem de fichas usa — sem acento e sem caixa.
  const autorChave = chaveDoNome(lerAutor());
  const minhaPessoa = autorChave ? pessoas.find(p => chaveDoNome(p.nome) === autorChave)?.id ?? null : null;
  const ativosAvancados = (objetivoFiltro ? 1 : 0) + (donoFiltro ? 1 : 0) + (situacao !== 'todas' ? 1 : 0);

  const riscosPorIni = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const a of acoes_risco) {
      if (a.status === 'cancelada' || !a.iniciativa_id || !a.risco_id) continue;
      const s = m.get(a.iniciativa_id) ?? new Set<string>();
      s.add(a.risco_id);
      m.set(a.iniciativa_id, s);
    }
    return m;
  }, [acoes_risco]);

  /** A mesma regra serve ao filtro e à contagem do chip: duas cópias divergiriam. */
  const naVisao = useCallback((i: Iniciativa, chave: Exclude<Visao, ''>) => {
    if (chave === 'minhas') return i.dono_id === minhaPessoa;
    if (chave === 'fim_vencido') return fimVencido(i, hojeStr);
    if (chave === 'paradas') return idsParadas.has(i.id);
    if (chave === 'sem_kr') return semKr(i, krPorId);
    const fim = fimDaIniciativa(i);
    return !!fim && fim >= trimestre.ini && fim <= trimestre.fim;
  }, [minhaPessoa, hojeStr, idsParadas, krPorId, trimestre.ini, trimestre.fim]);
  const contagemVisoes = useMemo(
    () => Object.fromEntries(VISOES.map(v => [v.chave, iniciativas.filter(i => naVisao(i, v.chave)).length])) as Record<Exclude<Visao, ''>, number>,
    [iniciativas, naVisao],
  );

  const filtradas = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return iniciativas.filter(i => {
      if (idsDoRecorte && !idsDoRecorte.has(i.id)) return false;
      if (visao && !naVisao(i, visao)) return false;
      if (situacao === 'ativas' && !iniciativaAtiva(i)) return false;
      if (situacao === 'atencao' && !atencao.has(i.id)) return false;
      if (situacao !== 'todas' && situacao !== 'ativas' && situacao !== 'atencao' && i.status !== situacao) return false;
      if (objetivoFiltro && i.objetivo_id !== objetivoFiltro) return false;
      if (donoFiltro === 'sem' ? !!i.dono_id : donoFiltro && i.dono_id !== donoFiltro) return false;
      if (!q) return true;
      const obj = i.objetivo_id ? objetivoPorId.get(i.objetivo_id)?.descricao ?? '' : '';
      const dono = i.dono_id ? pessoaPorId.get(i.dono_id) ?? '' : '';
      return [i.nome, i.descricao, i.recurso, obj, dono].join(' ').toLowerCase().includes(q);
    });
  }, [iniciativas, idsDoRecorte, busca, situacao, objetivoFiltro, donoFiltro, atencao, objetivoPorId, pessoaPorId, visao, naVisao]);

  /** Grupos da lista. A ordem interna é sempre a da priorização — o que decide primeiro fica em cima. */
  const grupos = useMemo(() => {
    // `chave` viaja junto do grupo porque é ela que identifica: o `titulo` é
    // rótulo, e rótulo repete. Dois objetivos sem descrição preenchida viram
    // dois grupos distintos chamados "Sem objetivo", e usar o título como
    // `key` do React fazia os dois disputarem a mesma identidade — React
    // avisa, e pode duplicar ou omitir filhos.
    const acc = new Map<string, { chave: string; titulo: string; nota: string; itens: Iniciativa[] }>();

    for (const i of filtradas) {
      let chave: string;
      let titulo: string;
      if (agrupamento === 'objetivo') {
        chave = i.objetivo_id ?? '';
        const o = i.objetivo_id ? objetivoPorId.get(i.objetivo_id) : undefined;
        titulo = !o?.descricao || o.descricao === OBJETIVO_BALDE ? 'Sem objetivo vinculado' : o.descricao;
      } else if (agrupamento === 'origem') {
        chave = i.fonte;
        titulo = ROTULO_FONTE[i.fonte];
      } else {
        chave = i.dono_id ?? '';
        titulo = i.dono_id ? pessoaPorId.get(i.dono_id) ?? 'Dono removido' : 'Sem dono';
      }
      const g = acc.get(chave) ?? { chave, titulo, nota: '', itens: [] };
      g.itens.push(i);
      acc.set(chave, g);
    }

    const lista = [...acc.values()];
    for (const g of lista) {
      g.itens.sort((a, b) => {
        if (ordem === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
        if (ordem === 'prazo') {
          const da = dataPlanoMarco(proximos.get(a.id)) || '9999';
          const db = dataPlanoMarco(proximos.get(b.id)) || '9999';
          if (da !== db) return da.localeCompare(db);
        }
        const pa = computePrioriz(a);
        const pb = computePrioriz(b);
        if (pa == null && pb == null) return a.nome.localeCompare(b.nome, 'pt-BR');
        if (pa == null) return 1;
        if (pb == null) return -1;
        return pb - pa;
      });
      const soma = g.itens.reduce((s, i) => s + (i.impacto_rs ?? 0), 0);
      g.nota = soma > 0 ? formatarMoeda(soma) : `${g.itens.length}`;
    }

    // Balde da migração por último; no resto, o grupo mais cheio primeiro.
    return lista.sort((a, b) => {
      const ba = a.titulo === 'Sem objetivo vinculado' ? 1 : 0;
      const bb = b.titulo === 'Sem objetivo vinculado' ? 1 : 0;
      if (ba !== bb) return ba - bb;
      return b.itens.length - a.itens.length;
    });
  }, [filtradas, agrupamento, objetivoPorId, pessoaPorId, ordem, proximos]);

  const vencidas = useMemo(() => iniciativas.filter(i => fimVencido(i, hojeStr)), [iniciativas, hojeStr]);
  const sugestao = useMemo(
    () => comecePorAqui({ iniciativas, vencidas, marcos, atrasadas: saude.atrasadas, semMarco: saude.semMarco, hoje: hojeStr }),
    [iniciativas, vencidas, marcos, saude, hojeStr],
  );

  const atual = selecionada ? iniciativas.find(i => i.id === selecionada) ?? null : null;

  // O lote da barra é o que a LISTA mostra e venceu. Sem filtro ele é o mesmo da
  // faixa do topo, e o botão fica só lá: uma ação, um lugar. Com um recorte a
  // faixa cede ao aviso dele, e o botão volta.
  const doLote = useMemo(() => filtradas.filter(i => fimVencido(i, hojeStr)), [filtradas, hojeStr]);
  const loteNaFaixa = !recorte && doLote.length === vencidas.length;

  function comeceAqui(): ReactNode {
    if (!sugestao) return null;
    const nome = (i: Iniciativa) => <b>{i.nome || 'iniciativa sem nome'}</b>;
    if (sugestao.kind === 'fim_vencido') {
      const lista = sugestao.iniciativas;
      const fim = fimDaIniciativa(lista[0]);
      const dias = fim ? diasDesde(fim, hojeStr) : 0;
      return (
        <Insight acao={{ rotulo: lista.length === 1 ? 'Replanejar' : `Replanejar as ${lista.length}`, onClick: () => setReplanejando(lista) }}>
          {lista.length === 1
            ? <>replaneje {nome(lista[0])}: o fim {dias === 1 ? 'venceu ontem' : `venceu há ${dias} dias`}.</>
            : <>replaneje as <b>{lista.length} iniciativas</b> com o fim vencido: um motivo só, com todas as datas na mesma grade.</>}
        </Insight>
      );
    }
    if (sugestao.kind === 'marco_vencido') {
      return (
        <Insight acao={{ rotulo: 'Abrir iniciativa', onClick: () => abrir(sugestao.iniciativa.id) }}>
          entregue ou replaneje o marco “{sugestao.marco.nome || 'sem nome'}”, de {nome(sugestao.iniciativa)}: venceu há
          {' '}<b>{plural(sugestao.dias, 'dia', 'dias')}</b>
          {sugestao.n > 1 ? `, o mais antigo entre ${sugestao.n} iniciativas com marco vencido.` : '.'}
        </Insight>
      );
    }
    if (sugestao.kind === 'sem_marco') {
      return (
        <Insight acao={{ rotulo: 'Abrir iniciativa', onClick: () => abrir(sugestao.iniciativa.id) }}>
          defina o primeiro marco de {nome(sugestao.iniciativa)}
          {sugestao.n > 1
            ? <>, a de maior prioridade entre <b>{sugestao.n} ativas sem marco</b>.</>
            : ': sem ele não há como verificar a entrega.'}
        </Insight>
      );
    }
    return (
      <Insight acao={{ rotulo: 'Definir data', onClick: () => setMarcoSemData(sugestao.marco) }}>
        dê uma data ao marco “{sugestao.marco.nome || 'sem nome'}”, de {nome(sugestao.iniciativa)}: sem data não há como medir atraso
        {sugestao.n > 1 ? <>, e são <b>{sugestao.n} marcos</b> assim.</> : '.'}
      </Insight>
    );
  }

  // A seleção pertence à URL; voltar para a lista não seleciona outro item.

  async function excluir(i: Iniciativa) {
    const presas = acoes_risco.filter(a => a.iniciativa_id === i.id).length;
    const nMarcos = marcosDe.get(i.id)?.length ?? 0;
    const partes = ['Ela some do portfólio.'];
    partes.push(nMarcos > 0 ? `${plural(nMarcos, 'O marco vai', 'Os ' + nMarcos + ' marcos vão')} junto.` : 'Não tem marco cadastrado.');
    if (presas > 0) partes.push(`${plural(presas, 'A ação de risco vinculada volta', 'As ' + presas + ' ações de risco vinculadas voltam')} a ser mitigação autônoma — o risco continua tratado, mas sem sustentar objetivo.`);
    if (!(await confirmar({
      titulo: `Excluir "${i.nome || 'iniciativa sem nome'}"?`,
      consequencia: partes.join(' '),
      rotuloConfirmar: 'Excluir iniciativa',
    }))) return;
    const ok = await deleteEntidade('iniciativas', i.id);
    if (ok) { setEditando(null); onSelecionar(null); }
  }

  if (loading && iniciativas.length === 0) {
    return (
      <div className="tab-page-lg iniciativas-page">
        <div className="app-loading" role="status" aria-label="Carregando iniciativas…">
          <div className="skeleton-table">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-lg iniciativas-page">
      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="error-banner-dismiss" onClick={clearError} aria-label="Fechar aviso">×</button>
        </div>
      )}

      {!selecionada && (
        <CabecalhoAba
          aba="iniciativas"
          titulo={iniciativas.length === 0 ? 'Iniciativas' : atencao.size === 0 ? 'Nenhuma iniciativa pede atenção' : (
            <>
              <em>{plural(atencao.size, 'iniciativa', 'iniciativas')}</em>
              {' '}{atencao.size === 1 ? 'pede' : 'pedem'} atenção
              {paradas.length > 0 && `, ${paradas.length} ${paradas.length === 1 ? 'está parada' : 'estão paradas'}`}
            </>
          )}
          subtitulo={(
            <>
              {origem.deRisco.iniciativas} nasceram de risco · {origem.deOportunidade.iniciativas} de
              oportunidade · {plural(iniciativas.filter(iniciativaAtiva).length, 'ativa', 'ativas')}
            </>
          )}
          principal={{
            rotulo: '+ Nova iniciativa',
            onClick: () => setCriando(true),
            desabilitado: objetivos.length === 0,
            ajuda: objetivos.length === 0
              ? 'Cadastre um objetivo primeiro — iniciativa sem objetivo não é salva.'
              : undefined,
          }}
          faixa={comeceAqui()}
        />
      )}

      {!selecionada && iniciativas.length > 0 && (
        <KpiRow colunas={4}>
          <Kpi label="No portfólio" valor={saude.total} onClick={() => setSituacao('todas')} ativo={situacao === 'todas'} />
          <Kpi label="Ativas" valor={saude.ativas} sub="Aprovadas, em execução ou pausadas" acento="brand" onClick={() => setSituacao('ativas')} ativo={situacao === 'ativas'} />
          <Kpi label="Precisam de atenção" valor={atencao.size} sub="Ativas sem marco ou com marco vencido" acento="alto" {...(atencao.size > 0 ? julgar('atencao', 'Atenção') : {})} onClick={() => setSituacao('atencao')} ativo={situacao === 'atencao'} />
          <Kpi label="Concluídas" valor={saude.concluidas} acento="baixo" {...(saude.concluidas > 0 ? julgar('ok', 'Entregue') : {})} onClick={() => setSituacao('concluida')} ativo={situacao === 'concluida'} />
        </KpiRow>
      )}

      {!selecionada && iniciativas.length > 0 && (
        <FaltamDados
          itens={faltamDadosDasIniciativas({ iniciativas, marcos }).map(f => ({
            rotulo: f.rotulo, feitos: f.feitos, total: f.total,
          }))}
        />
      )}

      {selecionada && (
        <div className="ini-page-detail">
          <div className="ini-back-bar">
            <button className="btn btn-ghost" onClick={() => onSelecionar(null)}>← Voltar ao portfólio</button>
            <h1 ref={tituloRef} tabIndex={-1}>Detalhe da iniciativa</h1>
          </div>
          {atual ? <IniciativaDetalhe
            key={atual.id} iniciativa={atual}
            objetivo={atual.objetivo_id ? objetivoPorId.get(atual.objetivo_id) ?? null : null}
            pessoas={pessoas} marcos={marcos} acoes={acoes_risco} riscos={riscos} pf={pf}
            onEditar={() => setEditando(atual)} onAbrirRisco={onAbrirRisco}
          /> : <div className="card"><EmptyState message="Iniciativa não encontrada" hint="Ela pode ter sido removida. Volte ao portfólio para consultar as iniciativas disponíveis." /></div>}
        </div>
      )}

      {!selecionada && (iniciativas.length === 0 ? (
        <div className="card">
          <EmptyState
            message="Nenhuma iniciativa no portfólio"
            hint={objetivos.length === 0
              ? 'Cadastre um objetivo para vincular sua primeira iniciativa.'
              : 'Crie a primeira, ou extraia as que já existem dentro dos planos de ação pela Triagem.'}
            action={objetivos.length > 0
              ? { label: '+ Nova iniciativa', onClick: () => setCriando(true) }
              : undefined}
          />
        </div>
      ) : (
        <section className="ini-portfolio" aria-label="Portfólio de iniciativas">
          <div className="card ini-toolbar">
            <div className="ini-visoes" role="group" aria-label="Visões salvas">
              <button
                className={`filter-pill${visao === '' ? ' active' : ''}`}
                aria-pressed={visao === ''}
                onClick={() => setVisao('')}
              >
                Todas<b className="ini-visao-n tabular">{iniciativas.length}</b>
              </button>
              {VISOES.map(v => {
                const semAutor = v.chave === 'minhas' && !minhaPessoa;
                return (
                  <button
                    key={v.chave}
                    className={`filter-pill${visao === v.chave ? ' active' : ''}`}
                    aria-pressed={visao === v.chave}
                    disabled={semAutor}
                    title={semAutor ? 'Diga quem é você no cabeçalho para ver as suas.' : v.title}
                    onClick={() => setVisao(visao === v.chave ? '' : v.chave)}
                  >
                    {v.label}
                    {!semAutor && <b className="ini-visao-n tabular">{contagemVisoes[v.chave]}</b>}
                  </button>
                );
              })}
            </div>
            <div className="ini-busca-linha">
              <input ref={buscaRef} className="search-input" aria-label="Buscar iniciativas" placeholder="Buscar por iniciativa, objetivo ou responsável…  ( / )" value={busca} onChange={e => setBusca(e.target.value)} />
              <button className="btn btn-ghost" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(!filtrosAbertos)}>
                Filtros{ativosAvancados > 0 ? ` · ${ativosAvancados}` : ''} <span className="seta-menu" aria-hidden="true" />
              </button>
            </div>
            {filtrosAbertos && (
              <div className="ini-filters">
                <label>Objetivo<select className="select-filter" value={objetivoFiltro} onChange={e => setObjetivoFiltro(e.target.value)}><option value="">Todos os objetivos</option>{objetivos.map(o => <option key={o.id} value={o.id}>{o.descricao === OBJETIVO_BALDE ? 'Sem objetivo vinculado' : o.descricao || 'Sem descrição'}</option>)}</select></label>
                <label>Responsável<select className="select-filter" value={donoFiltro} onChange={e => setDonoFiltro(e.target.value)}><option value="">Todos os responsáveis</option><option value="sem">Sem responsável</option>{pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
                <label>Situação<select className="select-filter" value={situacao} onChange={e => setSituacao(e.target.value)}><option value="todas">Todas as situações</option><option value="ativas">Ativas</option><option value="atencao">Precisam de atenção</option>{Object.entries(ROTULO_STATUS_INICIATIVA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              </div>
            )}
            <div className="ini-list-controls">
              <div className="filter-pills" aria-label="Agrupar iniciativas">{AGRUPAMENTOS.map(a => <button key={a.chave} className={`filter-pill${agrupamento === a.chave ? ' active' : ''}`} aria-pressed={agrupamento === a.chave} onClick={() => setAgrupamento(a.chave)}>{a.label}</button>)}</div>
              <label className="ini-ordem">Ordenar por<select className="select-filter" value={ordem} onChange={e => setOrdem(e.target.value)}><option value="prioridade">Maior prioridade</option><option value="prazo">Próximo prazo</option><option value="nome">Nome</option></select></label>
              <span role="status">{filtradas.length} de {iniciativas.length} iniciativas</span>
              <button className="btn btn-ghost" onClick={limparFiltros}>Limpar filtros</button>
              {doLote.length > 0 && !loteNaFaixa && (
                <button
                  className="btn btn-ghost ini-replanejar"
                  title="Novo fim e novas datas de marco, com um motivo só."
                  onClick={() => setReplanejando(doLote)}
                >
                  Replanejar em lote · {doLote.length}
                </button>
              )}
            </div>
          </div>
          {grupos.length === 0 ? <div className="card"><EmptyState message="Nenhuma iniciativa com esses filtros" action={{ label: 'Limpar filtros', onClick: limparFiltros }} /></div> : grupos.map(g => {
            const chave = `${agrupamento}:${g.chave}`;
            const fechado = recolhidos.includes(chave);
            const semObjetivo = agrupamento === 'objetivo' && g.titulo === 'Sem objetivo vinculado';
            const cor: CorFaixa = semObjetivo ? 'alerta' : agrupamento === 'objetivo' ? 'objetivo' : 'iniciativa';
            return <section className="card ini-portfolio-group" key={chave}>
              <FaixaGrupo
                como="h2"
                cor={cor}
                titulo={g.titulo}
                contagem={plural(g.itens.length, 'iniciativa', 'iniciativas')}
                direita={<>
                  {g.nota !== `${g.itens.length}` && <span className="ini-group-nota tabular" title="Soma do impacto em R$ das iniciativas do grupo">{g.nota}</span>}
                  <button
                    type="button"
                    className="ini-group-toggle"
                    aria-expanded={!fechado}
                    aria-label={`${fechado ? 'Expandir' : 'Recolher'} ${g.titulo}`}
                    onClick={() => setRecolhidos(fechado ? recolhidos.filter(k => k !== chave) : [...recolhidos, chave])}
                  ><span aria-hidden="true">{fechado ? '▸' : '▾'}</span></button>
                </>}
              />
              {!fechado && <>
                <div className="ini-portfolio-columns" aria-hidden="true"><span>Iniciativa / objetivo</span><span>Responsável</span><span>Situação</span><span>Próximo marco</span><span>Prioridade</span><span /></div>
                {g.itens.map(i => {
                  const p = computePrioriz(i);
                  const marco = proximos.get(i.id);
                  const lista = (marcosDe.get(i.id) ?? []).filter(m => m.status !== 'cancelado');
                  const entregues = lista.filter(m => m.status === 'entregue').length;
                  const cobertos = riscosPorIni.get(i.id)?.size ?? 0;
                  const obj = i.objetivo_id ? objetivoPorId.get(i.objetivo_id)?.descricao : null;
                  return <div className="ini-portfolio-row" key={i.id}>
                    <div className="ini-row-title"><button id={`iniciativa-${i.id}`} className="ini-open" onClick={() => abrir(i.id)}>{i.nome || 'Iniciativa sem nome'}</button><span>{obj && obj !== OBJETIVO_BALDE ? obj : 'Sem objetivo vinculado'}</span>{(() => {
                      if (!iniciativaAberta(i) && !i.kr_id) return null;
                      const kr = i.kr_id ? krPorId.get(i.kr_id) : undefined;
                      return kr && kr.objetivo_id === i.objetivo_id
                        ? <span className="ini-row-kr" title={kr.titulo}>Move KR {numeroDoKr.get(kr.id)} · {kr.titulo || 'sem título'}</span>
                        : <button type="button" className="link-ini ini-row-kr" data-fraco="" onClick={() => setEscolhendoKr(i)}>Não move KR · escolher →</button>;
                    })()}<small>{ROTULO_FONTE[i.fonte]} · {plural(cobertos, 'risco vinculado', 'riscos vinculados')}</small>{(!obj || obj === OBJETIVO_BALDE) && <button className="link-ini ini-assign" onClick={() => setEditando(i)}>Vincular objetivo</button>}</div>
                    <div className="ini-row-cell" data-label="Responsável">{i.dono_id ? pessoaPorId.get(i.dono_id) ?? 'Responsável removido' : 'Sem responsável'}</div>
                    <div className="ini-row-cell" data-label="Situação"><span className="badge" data-badge={BADGE_STATUS_INICIATIVA[i.status]}>{ROTULO_STATUS_INICIATIVA[i.status]}</span>{(() => {
                      const fim = fimDaIniciativa(i);
                      if (!fim) return null;
                      if (!fimVencido(i, hojeStr)) return <small>fim {formatarData(fim)}</small>;
                      const dias = diasDesde(fim, hojeStr);
                      return <small className="ini-fim-vencido"><span aria-hidden="true">▲</span> fim {formatarData(fim)} · {dias === 1 ? 'venceu ontem' : `venceu há ${dias} dias`}</small>;
                    })()}</div>
                    <div className="ini-row-cell" data-label="Próximo marco">
                      {/* O stepper diz quantos marcos já passaram; o nome ao lado diz
                          qual é o próximo. Cor nunca sozinha: o title carrega a conta. */}
                      {lista.length > 0 && (
                        <span className="marco-stepper" role="img" aria-label={`${entregues} de ${lista.length} marcos entregues`} title={lista.map(m => `${m.nome || 'Marco sem nome'}: ${ROTULO_FORMA_MARCO[formaDoMarco(m, hojeStr, marco?.id)]}`).join('\n')}>
                          {lista.map(m => <MarcoQuadrado key={m.id} forma={formaDoMarco(m, hojeStr, marco?.id)} />)}
                          <span className="marco-stepper-n tabular">{entregues}/{lista.length}</span>
                        </span>
                      )}
                      <span>{marco?.nome || (lista.length > 0 ? 'Sem marco pendente' : 'Sem marco definido')}</span>
                      {marco && (dataPlanoMarco(marco)
                        ? <small>{formatarData(dataPlanoMarco(marco))}</small>
                        : <button type="button" className="link-ini ini-definir-data" onClick={() => setMarcoSemData(marco)}>definir data →</button>)}
                      {(() => {
                        const semData = lista.find(m => m.status === 'previsto' && !dataPlanoMarco(m));
                        return semData && semData.id !== marco?.id
                          ? <button type="button" className="link-ini ini-definir-data" onClick={() => setMarcoSemData(semData)}>“{semData.nome || 'Marco'}”: definir data →</button>
                          : null;
                      })()}
                      {atencao.has(i.id) && <span className="badge" data-badge="atencao">{saude.atrasadas.some(a => a.id === i.id) ? 'Marco vencido' : 'Sem marco'}</span>}
                    </div>
                    <div className="ini-row-cell" data-label="Prioridade" title="Impacto ÷ esforço + gravidade, de 1,2 a 10. Quanto maior, maior a prioridade.">
                      {/* Sem pill colorido: prioridade não é severidade, e o número sem
                          referência de escala ("6,25") não dizia se era muito ou pouco. */}
                      {p == null
                        ? <button className="nao-preenchido" onClick={() => setEditando(i)}>Não preenchido</button>
                        : <span className="prio"><span className="prio-num tabular">{String(round2(p)).replace('.', ',')}</span><span className="prio-escala">/10</span></span>}
                    </div>
                    <button className="ini-row-arrow" aria-label={`Abrir ${i.nome || 'iniciativa sem nome'}`} onClick={() => abrir(i.id)}>↗</button>
                  </div>;
                })}
              </>}
            </section>;
          })}
        </section>
      ))}

      {dialogoConfirmacao}

      {marcoSemData && (
        <MarcoModal
          key={marcoSemData.id}
          marco={marcoSemData}
          iniciativaId={marcoSemData.iniciativa_id ?? ''}
          iniciativaNome={iniciativas.find(i => i.id === marcoSemData.iniciativa_id)?.nome || 'Iniciativa sem nome'}
          erro={error}
          onSalvar={dados => patchEntidade('marcos', marcoSemData.id, dados, marcoSemData.version)}
          onClose={() => setMarcoSemData(null)}
        />
      )}

      {replanejando && (
        <ReplanejarModal
          iniciativas={replanejando}
          marcos={marcos}
          hoje={hojeStr}
          erro={error}
          onReplanejar={replanejar}
          onClose={() => setReplanejando(null)}
        />
      )}

      {escolhendoKr && (
        <VinculoKrModal
          alvo={{ tipo: 'iniciativa', iniciativa: escolhendoKr }}
          objetivos={objetivos}
          krs={krs}
          iniciativas={iniciativas}
          erro={error}
          onVincular={(ini, kr) => patchEntidade('iniciativas', ini.id, { kr_id: kr.id, objetivo_id: kr.objetivo_id }, ini.version)}
          onClose={() => setEscolhendoKr(null)}
        />
      )}

      {(criando || novoObjetivoId) && (
        <IniciativaModal
          objetivos={objetivos}
          krs={krs}
          pessoas={pessoas}
          qtdMarcos={0}
          objetivoInicial={novoObjetivoId} erro={error}
          onSalvar={dados => createEntidade('iniciativas', dados)}
          onClose={() => { setCriando(false); onNovaIniciativaFechada?.(); }}
        />
      )}

      {editando && (
        <IniciativaModal
          key={editando.id}
          iniciativa={editando}
          objetivos={objetivos}
          krs={krs}
          pessoas={pessoas}
          qtdMarcos={marcosDe.get(editando.id)?.length ?? 0}
          erro={error} onSalvar={dados => patchEntidade('iniciativas', editando.id, dados, editando.version)}
          onExcluir={() => { void excluir(editando); }}
          onClose={() => setEditando(null)}
        />
      )}
    </div>
  );
}
