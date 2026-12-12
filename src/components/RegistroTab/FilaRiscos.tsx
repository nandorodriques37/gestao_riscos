import { useMemo, useState, type ReactNode } from 'react';
import type { AcaoRisco, Iniciativa, Pessoa, RiskRecord, StoredRiskRecord } from '../../types';
import type { SaveStatus } from '../../hooks/useStoredCollection';
import { computeScore, scoreTier, ROTULO_TIER } from '../../lib/calculations';
import { nomeRisco, plural } from '../../lib/portfolioLabels';
import {
  acoesPorRisco, donoDoRisco, faltamDadosDosRiscos, filaDeDecisao, hojeISO, riscosMapeados,
  riscosMitigados, GRUPOS_FILA, type GrupoFila, type RiscoComTratamento,
} from '../../lib/portfolioMetrics';
import { criticosDoGrupo, dicaDaFila, textoTratamento, tituloDaFila } from '../../lib/filaRiscosUi';
import { julgar } from '../../lib/portfolioUi';
import { Kpi, KpiRow } from '../common/Kpi';
import { Insight } from '../common/Insight';
import { EmptyState } from '../common/EmptyState';
import { FaixaGrupo } from '../common/FaixaGrupo';
import { FaltamDados } from '../common/FaltamDados';
import { useConfirmacao } from '../common/Confirmacao';

/** Aba do modal do risco em que cada ação da linha cai. */
export type AbaRisco = 'resumo' | 'tratamento';

interface FilaRiscosProps {
  records: StoredRiskRecord[];
  acoes: AcaoRisco[];
  iniciativas: Iniciativa[];
  pessoas: Pessoa[];
  saveStatus: Record<string, SaveStatus | undefined>;
  /** Grava a situação do risco com a versão que a tela leu (409 vira `saveStatus` 'conflict'). */
  onAtualizarRisco: (id: string, patch: Partial<RiskRecord>) => Promise<boolean>;
  onAbrirRisco: (id: string, aba?: AbaRisco) => void;
  /** Leva à tabela, onde cada campo vazio se preenche. */
  onVerRegistro: () => void;
  onAddRow: () => void;
  cabecalho: (titulo: ReactNode, subtitulo: string) => ReactNode;
  /** Só para o teste fixar o dia. */
  hoje?: string;
}

const ROTULO_GRUPO: Record<GrupoFila, string> = {
  pronto_fechar: 'Pronto para fechar',
  sem_tratamento: 'Sem tratamento',
  em_tratamento: 'Em tratamento',
  mitigado: 'Mitigado',
  aceito: 'Aceito (convivência declarada)',
};

const COR_GRUPO: Record<GrupoFila, string> = {
  pronto_fechar: 'var(--brand-text)',
  sem_tratamento: 'var(--coral-texto)',
  em_tratamento: 'var(--ink-3)',
  mitigado: 'var(--success)',
  aceito: 'var(--ink-3)',
};

/** Quantas linhas cada grupo mostra antes do "ver todos". */
const LINHAS_VISIVEIS = 5;
/** Os dois grupos que pedem decisão agora abrem expandidos; o resto é consulta. */
const ABERTOS_DE_INICIO: readonly GrupoFila[] = ['pronto_fechar', 'sem_tratamento'];
const TIER_NIVEL = { baixo: 1, medio: 2, alto: 3, critico: 4, null: 0 } as const;

/** Criticidade: quatro barras e a palavra, nunca só a cor. */
function Criticidade({ score }: { score: number | null }) {
  const tier = scoreTier(score);
  const nivel = TIER_NIVEL[tier];
  return (
    <span className="fila-crit" data-tier={tier}>
      <span className="fila-crit-barras" aria-hidden="true">
        {[1, 2, 3, 4].map(n => <i key={n} data-on={n <= nivel ? 'true' : undefined} />)}
      </span>
      <span>{ROTULO_TIER[tier]}</span>
      <span className="tabular fila-crit-nota">{score}</span>
    </span>
  );
}

export function FilaRiscos({
  records, acoes, iniciativas, pessoas, saveStatus, onAtualizarRisco, onAbrirRisco,
  onVerRegistro, onAddRow, cabecalho, hoje,
}: FilaRiscosProps) {
  const [confirmar, dialogo] = useConfirmacao();
  const [expandidos, setExpandidos] = useState<Set<GrupoFila>>(() => new Set(ABERTOS_DE_INICIO));
  const [todos, setTodos] = useState<Set<GrupoFila>>(() => new Set());
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const dia = hoje ?? hojeISO();
  const ano = Number(dia.slice(0, 4));
  const nomePorId = useMemo(() => new Map(pessoas.map(p => [p.id, p.nome])), [pessoas]);
  const porRisco = useMemo(() => acoesPorRisco(acoes), [acoes]);
  const fila = useMemo(() => filaDeDecisao(records, acoes, iniciativas), [records, acoes, iniciativas]);
  const mapeados = useMemo(() => riscosMapeados(records), [records]);
  const falta = useMemo(() => faltamDadosDosRiscos(records, acoes, nomePorId), [records, acoes, nomePorId]);
  const mitigadosNoAno = useMemo(() => riscosMitigados(records, ano).length, [records, ano]);

  const { grupos } = fila;
  const prontos = grupos.pronto_fechar;
  const criticosProntos = criticosDoGrupo(prontos);
  const criticosSem = criticosDoGrupo(grupos.sem_tratamento);
  const semNotaNoSem = grupos.sem_tratamento.filter(t => computeScore(t.risco) == null).length;
  const dica = dicaDaFila(fila);

  /** O mesmo gesto do Rastro ("Confirmar mitigado"): situação + data, com a versão da tela. */
  function patchMitigado(): Partial<RiskRecord> {
    return { situacao: 'mitigado', data_situacao: dia };
  }

  function mensagemDeFalha(id: string): string {
    return saveStatus[id] === 'conflict'
      ? 'Outra pessoa editou este risco. A versão dela já está na tela — confira e declare de novo.'
      : 'Não foi possível salvar. Tente de novo.';
  }

  async function declarar(t: RiscoComTratamento) {
    setAviso(null);
    const ok = await confirmar({
      titulo: `Declarar "${nomeRisco(t.risco)}" como mitigado?`,
      consequencia: `O tratamento está entregue e você confirma que a ameaça caiu de fato. O risco sai da fila e passa a contar como mitigado em ${ano}, com a data de hoje.`,
      rotuloConfirmar: 'Declarar mitigado',
      perigo: false,
    });
    if (!ok) return;
    setOcupado(true);
    const salvou = await onAtualizarRisco(t.risco.id, patchMitigado());
    setOcupado(false);
    setAviso(salvou ? `Declarado mitigado: ${nomeRisco(t.risco)}.` : mensagemDeFalha(t.risco.id));
  }

  async function fecharCriticos() {
    setAviso(null);
    const lista = criticosProntos;
    const ok = await confirmar({
      titulo: `Fechar ${plural(lista.length, 'risco crítico', 'riscos críticos')} como mitigados?`,
      consequencia: (
        <>
          <p>Todos têm o tratamento entregue. Cada um passa a contar como mitigado em {ano}, com a data de hoje:</p>
          <ul className="fila-lista-confirma">
            {lista.map(t => <li key={t.risco.id}>{nomeRisco(t.risco)}</li>)}
          </ul>
        </>
      ),
      rotuloConfirmar: `Declarar ${lista.length === 1 ? 'mitigado' : `${lista.length} mitigados`}`,
      perigo: false,
    });
    if (!ok) return;
    setOcupado(true);
    let feitos = 0;
    for (const t of lista) {
      // Um por vez, cada um com a sua versão: no primeiro 409 a fila para e diz onde.
      if (!(await onAtualizarRisco(t.risco.id, patchMitigado()))) {
        setOcupado(false);
        setAviso(`${feitos} de ${lista.length} declarados. Parou em "${nomeRisco(t.risco)}": ${mensagemDeFalha(t.risco.id)}`);
        return;
      }
      feitos++;
    }
    setOcupado(false);
    setAviso(`${plural(feitos, 'risco declarado mitigado', 'riscos declarados mitigados')}.`);
  }

  function alternar(g: GrupoFila) {
    setExpandidos(prev => { const n = new Set(prev); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  }
  function verTodos(g: GrupoFila) {
    setTodos(prev => new Set(prev).add(g));
  }

  function acaoDoGrupo(g: GrupoFila): ReactNode {
    if (g === 'pronto_fechar' && criticosProntos.length > 0) {
      return (
        <button type="button" className="btn btn-ghost fila-lote" disabled={ocupado} onClick={() => { void fecharCriticos(); }}>
          Fechar {criticosProntos.length === 1 ? 'o crítico' : `os ${criticosProntos.length} críticos`} →
        </button>
      );
    }
    if (g === 'sem_tratamento' && grupos.sem_tratamento.length > 0) {
      const alvo = (criticosSem[0] ?? grupos.sem_tratamento[0]).risco;
      return (
        <button
          type="button" className="btn btn-ghost fila-lote"
          title={`Abre o plano de ação de "${nomeRisco(alvo)}", o mais crítico do grupo`}
          onClick={() => onAbrirRisco(alvo.id, 'tratamento')}
        >
          Criar plano de ação →
        </button>
      );
    }
    return null;
  }

  function linha(t: RiscoComTratamento, g: GrupoFila) {
    const r = t.risco;
    const score = computeScore(r);
    const dono = donoDoRisco(r, porRisco.get(r.id) ?? [], nomePorId);
    const nome = nomeRisco(r);
    return (
      <li key={r.id} className="fila-linha" data-grupo={g}>
        <div className="fila-risco">
          <button type="button" className="link-ini fila-risco-nome" title={nome} onClick={() => onAbrirRisco(r.id)}>{nome}</button>
          {r.area && <span className="fila-risco-area">{r.area}</span>}
        </div>
        <div className="fila-celula" data-rotulo="Criticidade">
          {score == null
            ? <button type="button" className="nao-preenchido" onClick={() => onAbrirRisco(r.id, 'resumo')}>dar nota P × I</button>
            : <Criticidade score={score} />}
        </div>
        <div className="fila-celula" data-rotulo="Tratamento">{textoTratamento(t, iniciativas)}</div>
        <div className="fila-celula" data-rotulo="Dono">
          {dono ?? <button type="button" className="nao-preenchido" onClick={() => onAbrirRisco(r.id, 'resumo')}>definir</button>}
        </div>
        <div className="fila-acao">
          {g === 'pronto_fechar' && (
            <button type="button" className="btn btn-navy" disabled={ocupado} onClick={() => { void declarar(t); }}>
              Declarar mitigado
            </button>
          )}
          {g === 'sem_tratamento' && (
            <button type="button" className="btn btn-ghost" onClick={() => onAbrirRisco(r.id, 'tratamento')}>+ Ação</button>
          )}
          {(g === 'em_tratamento' || g === 'aceito') && (
            <button type="button" className="btn btn-ghost" onClick={() => onAbrirRisco(r.id, 'tratamento')}>Abrir plano</button>
          )}
          {g === 'mitigado' && r.data_situacao && <span className="fila-data tabular">em {r.data_situacao.split('-').reverse().join('/')}</span>}
        </div>
        {(saveStatus[r.id] === 'conflict' || saveStatus[r.id] === 'error') && (
          <div className="fila-erro" role="alert">{mensagemDeFalha(r.id)}</div>
        )}
      </li>
    );
  }

  const vazio = mapeados.length === 0;
  const tituloFila = tituloDaFila(prontos.length);

  return (
    <div className="tab-page-lg">
      {cabecalho(
        vazio ? 'Fila de decisão dos riscos' : tituloFila,
        prontos.length > 0
          ? `O plano de ação deles terminou, mas o risco continua aberto.${criticosProntos.length > 0 ? ` ${plural(criticosProntos.length, 'é crítico', 'são críticos')}.` : ''} Fechar é uma decisão de quem acompanha: a ameaça caiu de fato?`
          : 'Cada risco mapeado no estado em que pede decisão: fechar, tratar ou acompanhar.',
      )}

      {vazio ? (
        <EmptyState
          contexto="Fila de decisão"
          message="Nenhum risco mapeado"
          hint="A fila nasce dos riscos com descrição. Cadastre o primeiro e ele aparece no grupo que pede decisão."
          action={{ label: '+ Adicionar registro', onClick: onAddRow }}
        />
      ) : (
        <>
          <KpiRow colunas={4}>
            <Kpi label="Registro" valor={mapeados.length} sub="riscos mapeados, com descrição" acento="brand" />
            <Kpi
              label="Decisão" valor={prontos.length}
              sub={criticosProntos.length > 0 ? `${plural(criticosProntos.length, 'crítico espera', 'críticos esperam')} decisão` : 'prontos para fechar'}
              acento="brand"
              {...(prontos.length > 0 ? julgar('atencao', 'Esperando você') : {})}
            />
            <Kpi
              label="Cobertura" valor={grupos.sem_tratamento.length}
              sub={semNotaNoSem > 0 ? `sem tratamento · ${semNotaNoSem} ainda sem nota` : 'sem tratamento'}
              acento="critico"
              {...(grupos.sem_tratamento.length > 0 ? julgar('risco', 'Descoberto') : {})}
            />
            <Kpi
              label="Resultado" valor={mitigadosNoAno}
              sub={`mitigado${mitigadosNoAno === 1 ? '' : 's'} confirmado${mitigadosNoAno === 1 ? '' : 's'} em ${ano}`} acento="baixo"
              {...(mitigadosNoAno > 0 ? julgar('ok', 'Conta para o comitê') : {})}
            />
          </KpiRow>

          <div className="fila-layout">
            <div className="fila-principal">
              {aviso && <div className="fila-aviso" role="status" aria-live="polite">{aviso}</div>}
              <div className="fila-cabecalho-colunas" aria-hidden="true">
                <span>Risco · área</span><span>Criticidade</span><span>Tratamento</span><span>Dono</span><span />
              </div>
              {GRUPOS_FILA.map(g => {
                const lista = grupos[g];
                if (lista.length === 0 && g === 'aceito') return null;
                const aberto = expandidos.has(g) && lista.length > 0;
                const visiveis = todos.has(g) ? lista : lista.slice(0, LINHAS_VISIVEIS);
                return (
                  <section key={g} className="fila-grupo" aria-label={ROTULO_GRUPO[g]} data-grupo={g}>
                    <FaixaGrupo
                      titulo={ROTULO_GRUPO[g]}
                      contagem={plural(lista.length, 'risco', 'riscos')}
                      cor={COR_GRUPO[g]}
                      direita={(
                        <>
                          {aberto && acaoDoGrupo(g)}
                          {lista.length > 0 && !ABERTOS_DE_INICIO.includes(g) && (
                            <button type="button" className="btn btn-ghost" aria-expanded={aberto} onClick={() => alternar(g)}>
                              {aberto ? 'Recolher ▾' : 'Expandir ▸'}
                            </button>
                          )}
                        </>
                      )}
                    />
                    {aberto && (
                      <>
                        <ul className="fila-lista">{visiveis.map(t => linha(t, g))}</ul>
                        {visiveis.length < lista.length && (
                          <div className="fila-mais">
                            e mais {lista.length - visiveis.length} ·{' '}
                            <button type="button" className="link-ini" onClick={() => verTodos(g)}>ver todos</button>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                );
              })}
              {fila.encerrados > 0 && (
                <p className="fila-encerrados">
                  {plural(fila.encerrados, 'risco obsoleto ou descartado fica', 'riscos obsoletos ou descartados ficam')} fora da fila — não pedem decisão.
                </p>
              )}
              {dica && <Insight>Comece por aqui: <b>{dica}</b></Insight>}
            </div>

            <FaltamDados
              itens={[
                { rotulo: 'Nota P × I', preenchidos: falta.total - falta.semNota, total: falta.total, onAbrir: onVerRegistro },
                { rotulo: 'Resposta escolhida', preenchidos: falta.total - falta.semResposta, total: falta.total, onAbrir: onVerRegistro },
                { rotulo: 'Dono do risco', preenchidos: falta.total - falta.semDono, total: falta.total, onAbrir: onVerRegistro },
                { rotulo: 'Exposição em R$', preenchidos: falta.total - falta.semExposicao, total: falta.total, onAbrir: onVerRegistro },
              ]}
            />
          </div>
        </>
      )}
      {dialogo}
    </div>
  );
}
