import { Fragment, useMemo, useState } from 'react';
import type { Pessoa, StoredTask, Tab } from '../../types';
import type { UsePortfolio } from '../../hooks/usePortfolio';
import { usoPorPessoa, hojeISO, concentracaoDeIniciativas, iniciativaAtiva } from '../../lib/portfolioMetrics';
import { linhasDePessoas, pessoasSemTrabalho, type LinhaPessoa } from '../../lib/pessoasCarga';
import { recorteDaPessoa } from '../../lib/recortes';
import { chaveDoNome } from '../../lib/planoDeAcao';
import { formatarNota, plural } from '../../lib/portfolioLabels';
import { CabecalhoAba } from '../common/CabecalhoAba';
import { Insight } from '../common/Insight';
import { FaltamDados } from '../common/FaltamDados';
import { ConcentracaoBarra } from './ConcentracaoBarra';
import { EmptyState } from '../common/EmptyState';
import { useConfirmacao } from '../common/Confirmacao';
import { PessoaLinha } from './PessoaLinha';
import { PessoaModal } from './PessoaModal';

interface PessoasTabProps {
  pf: UsePortfolio;
  /** As mesmas tarefas da aba Tarefas: o número daqui tem que bater com a lista de lá. */
  tarefas: StoredTask[];
  onIrPara: (tab: Tab, recorte?: string) => void;
}

/** "Ana", "Ana e Lis", "Ana, Lis e Joel", "Ana, Lis e mais 3 pessoas". */
function Nomes({ pessoas }: { pessoas: readonly Pessoa[] }) {
  const citadas = pessoas.length <= 3 ? pessoas : pessoas.slice(0, 2);
  const resto = pessoas.length - citadas.length;
  return (
    <>
      {citadas.map((p, i) => (
        <Fragment key={p.id}>
          {i === 0 ? '' : resto === 0 && i === citadas.length - 1 ? ' e ' : ', '}
          <b>{p.nome}</b>
        </Fragment>
      ))}
      {resto > 0 && ` e mais ${plural(resto, 'pessoa', 'pessoas')}`}
    </>
  );
}

/** Quantas vezes a carga cabe no teto: é a ordem de quem mais precisa de alívio. */
const excesso = (l: LinhaPessoa) => (l.dias ?? 0) / (l.teto || 1);
const soma = (linhas: LinhaPessoa[], valor: (l: LinhaPessoa) => number | null) => linhas.reduce((s, l) => s + (valor(l) ?? 0), 0);

export function PessoasTab({ pf, tarefas, onIrPara }: PessoasTabProps) {
  const {
    portfolio, loading, error, clearError,
    createEntidade, patchEntidade, deleteEntidade, mesclarPessoas,
  } = pf;
  const { pessoas, objetivos, iniciativas } = portfolio;

  const [editando, setEditando] = useState<Pessoa | null>(null);
  // "declarar teto" abre a ficha já no campo da capacidade.
  const [focarCapacidade, setFocarCapacidade] = useState(false);
  const [verSemTrabalho, setVerSemTrabalho] = useState(false);
  const [criando, setCriando] = useState(false);
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [mesclando, setMesclando] = useState(false);
  const [resumoMesclagem, setResumoMesclagem] = useState<string | null>(null);

  const hojeStr = hojeISO();
  const uso = useMemo(
    () => usoPorPessoa(pessoas, objetivos, iniciativas, tarefas),
    [pessoas, objetivos, iniciativas, tarefas],
  );
  /** Todas as fichas, de quem carrega mais para quem carrega menos. */
  const todas = useMemo(
    () => linhasDePessoas({ pessoas, objetivos, iniciativas, tarefas, hoje: hojeStr }),
    [pessoas, objetivos, iniciativas, tarefas, hojeStr],
  );
  const ativas = useMemo(() => todas.filter(l => l.pessoa.ativo), [todas]);
  const inativos = todas.length - ativas.length;
  const visiveis = mostrarInativos ? todas : ativas;
  const ociosas = useMemo(() => pessoasSemTrabalho(visiveis), [visiveis]);
  const naLista = verSemTrabalho ? visiveis : visiveis.filter(l => !ociosas.includes(l));
  // Uma escala só: antes, 25 e 60 dias tinham barras do mesmo comprimento.
  const escala = Math.max(1, ...visiveis.flatMap(l => [l.dias ?? 0, l.teto ?? 0]));

  /**
   * Nomes que só diferem por acento ou caixa. Acontece porque o editor de plano
   * de ação cadastra quem não existe: um "Joao" digitado sem acento vira uma
   * pessoa nova ao lado de "João".
   */
  const duplicados = useMemo(() => {
    const grupos = new Map<string, Pessoa[]>();
    for (const p of pessoas) {
      const k = chaveDoNome(p.nome);
      if (!k) continue;
      grupos.set(k, [...(grupos.get(k) ?? []), p]);
    }
    return [...grupos.values()].filter(g => g.length > 1);
  }, [pessoas]);

  const acima = useMemo(() => ativas.filter(l => l.acimaDoTeto).sort((a, b) => excesso(b) - excesso(a)), [ativas]);
  // Carga medida contra teto nenhum: o número existe e não diz se é demais.
  const semTeto = ativas.filter(l => l.dias != null && l.teto == null).map(l => l.pessoa);
  // Quem não declarou teto fica fora dos dois lados: a carga dele contra o teto
  // dos outros faria o time parecer mais cheio do que está.
  const comTeto = ativas.filter(l => l.dias != null && !!l.teto);
  const alocado = soma(comTeto, l => l.dias);
  const capacidade = soma(comTeto, l => l.teto);

  const conc = useMemo(() => concentracaoDeIniciativas(iniciativas, pessoas), [iniciativas, pessoas]);
  const concentrado = conc.lider?.pessoa != null && conc.total > 1 && conc.pctLider >= 50;
  const cargaDoLider = todas.find(l => l.pessoa.id === conc.lider?.pessoa?.id);
  /** Sem esforço em dias, a carga do mês não enxerga a iniciativa. */
  const iniciativasAtivas = iniciativas.filter(iniciativaAtiva);
  const primeiraSemTeto = ativas.find(l => l.teto == null)?.pessoa;
  const primeiraSemArea = ativas.find(l => !l.pessoa.area.trim())?.pessoa;
  const [confirmar, dialogoConfirmacao] = useConfirmacao();

  async function excluir(p: Pessoa) {
    const u = uso.find(x => x.pessoa.id === p.id);
    const consequencia = u && u.total > 0
      ? `${p.nome} responde por ${plural(u.total, 'item', 'itens')} (${plural(u.objetivos, 'objetivo', 'objetivos')}, `
        + `${plural(u.iniciativas, 'iniciativa', 'iniciativas')}, ${plural(u.trabalho, 'tarefa ou ação', 'tarefas e ações')}). Excluir não apaga esses itens — `
        + 'deixa todos sem dono, e não há como saber depois quem era. Se a pessoa apenas saiu do '
        + 'time, marque como inativa: o histórico fica de pé.'
      : 'A ficha some da lista. Nenhum objetivo, iniciativa ou tarefa depende dela.';
    if (!(await confirmar({
      titulo: `Excluir ${p.nome}?`,
      consequencia,
      rotuloConfirmar: 'Excluir pessoa',
    }))) return;
    const ok = await deleteEntidade('pessoas', p.id);
    if (ok) setEditando(null);
  }

  /**
   * Junta duas fichas da mesma pessoa: tudo que apontava para a origem passa a
   * apontar para o destino, e só então a origem é excluída. A ordem importa —
   * excluir antes deixaria os itens sem dono, que é exatamente o estrago que
   * esta função existe para desfazer.
   */
  async function mesclar(destino: Pessoa, origem: Pessoa) {
    if (!(await confirmar({
      titulo: `Juntar "${origem.nome}" em "${destino.nome}"?`,
      consequencia: `Tudo que hoje é de ${origem.nome} passa a ser de ${destino.nome}, e a ficha `
        + 'duplicada é excluída. Não dá para desfazer pela tela.',
      rotuloConfirmar: 'Juntar fichas',
      perigo: false,
    }))) return;

    setMesclando(true);
    // Quem repõe as FKs é o servidor. Esta função já fez isso aqui, item a
    // item, sobre três listas do pacote do portfólio — e não enxergava as
    // tarefas livres, que passaram a ter dono. Uma tabela esquecida não falha:
    // `set null` aceita, e o dono some calado de tudo que a pessoa carregava.
    const movidos = await mesclarPessoas(destino.id, origem.id);
    setMesclando(false);
    setResumoMesclagem(movidos == null
      ? `Não foi possível juntar "${origem.nome}" em "${destino.nome}".`
      : `"${origem.nome}" virou "${destino.nome}". ${plural(movidos, 'item movido', 'itens movidos')}.`);
  }

  /** Abre a ficha já no campo do teto. */
  function declararCapacidade(p: Pessoa) {
    setFocarCapacidade(true);
    setEditando(p);
  }
  function abrirFicha(p: Pessoa) {
    setFocarCapacidade(false);
    setEditando(p);
  }
  const verDaPessoa = (p: Pessoa, aba: 'iniciativas' | 'tarefas') => onIrPara(aba, recorteDaPessoa(aba, p.id));

  /** A carga de quem o título cita: ou o tamanho dela, ou por que não dá para medir. */
  function apoio(): string {
    if (ativas.length === 0) return 'Quem responde por objetivos, iniciativas e tarefas.';
    if (!conc.lider?.pessoa) return `${plural(ativas.length, 'pessoa ativa', 'pessoas ativas')}, com a carga em dias de projeto por mês.`;
    const { dias = null, teto = null } = cargaDoLider ?? {};
    if (dias == null) return 'Sem esforço e datas que cubram este mês, a carga não pode ser medida.';
    const quanto = `${dias < 2 ? 'É' : 'São'} ${formatarNota(dias)} ${dias < 2 ? 'dia' : 'dias'} de projeto neste mês`;
    return teto == null
      ? `${quanto}, sem capacidade declarada para comparar.`
      : `${quanto}, para ${formatarNota(teto)} de capacidade.`;
  }

  /** Quem passou do teto vem antes de quem não tem teto. */
  function faixa() {
    if (acima.length > 0) {
      const { pessoa, dias, teto } = acima[0];
      return (
        <Insight acao={{ rotulo: 'Abrir iniciativas', onClick: () => verDaPessoa(pessoa, 'iniciativas'), ajuda: 'Passe iniciativas a outra pessoa ou mova as datas' }}>
          alivie <b>{pessoa.nome}</b>: são <b>{formatarNota(dias)} dias</b> neste
          mês para {formatarNota(teto)} de capacidade, <b>{Math.round((excesso(acima[0]) - 1) * 100)}%</b> acima.
        </Insight>
      );
    }
    if (semTeto.length === 0) return null;
    return (
      <Insight acao={{ rotulo: 'Declarar capacidade', onClick: () => declararCapacidade(semTeto[0]) }}>
        declare a capacidade de <Nomes pessoas={semTeto} />: {semTeto.length === 1 ? 'tem' : 'têm'} carga medida e nenhum teto.
      </Insight>
    );
  }

  if (loading && pessoas.length === 0) {
    return (
      <div className="tab-page-lg">
        <div className="app-loading" role="status" aria-label="Carregando pessoas…">
          <div className="skeleton-table">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-row" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-page-lg">
      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="error-banner-dismiss" onClick={clearError} aria-label="Fechar aviso">×</button>
        </div>
      )}

      <CabecalhoAba
        aba="pessoas"
        titulo={ativas.length === 0 ? 'Pessoas' : conc.lider?.pessoa ? (
          conc.total === 1
            ? `${conc.lider.pessoa.nome} responde pela única iniciativa ativa`
            : (
              <>
                {conc.lider.pessoa.nome} responde por{' '}
                {concentrado ? <em>{conc.lider.n} das {conc.total}</em> : `${conc.lider.n} das ${conc.total}`} iniciativas ativas
              </>
            )
        ) : conc.total > 0
          ? `Nenhuma das ${conc.total} iniciativas ativas tem dono`
          : 'Nenhuma iniciativa ativa'}
        subtitulo={apoio()}
        ocasionais={{
          acoes: inativos > 0
            ? [{ rotulo: mostrarInativos ? 'Ocultar inativos' : `Mostrar inativos · ${inativos}`, onClick: () => setMostrarInativos(v => !v) }]
            : [],
        }}
        principal={{ rotulo: '+ Nova pessoa', onClick: () => setCriando(true) }}
        faixa={faixa()}
      />

      <div className="rol-pagina">
        {conc.total > 0 && ativas.length > 0 && (
          <ConcentracaoBarra
            conc={conc}
            nota={concentrado && conc.lider?.pessoa && (
              <>
                Se <b>{conc.lider.pessoa.nome}</b> sair, <b>{conc.pctLider}%</b> do portfólio ativo para junto.
                {conc.proximos.length > 0 && (
                  <> {conc.proximos.map(f => f.pessoa!.nome).join(' e ')} {conc.proximos.length === 1 ? 'é o próximo natural' : 'são os próximos naturais'}.</>
                )}
              </>
            )}
          />
        )}

        {resumoMesclagem && (
          <div className="card">
            <div className="bento-sub">{resumoMesclagem}</div>
          </div>
        )}

        {duplicados.length > 0 && (
          <div className="card pessoas-duplicadas">
            <div className="section-title">
              {plural(duplicados.length, 'nome repetido', 'nomes repetidos')}
            </div>
            <div className="bento-sub">
              Estas fichas têm o mesmo nome escrito de formas diferentes. Juntar transfere tudo
              para a ficha que você escolher e apaga a outra.
            </div>
            <div className="lista-linhas">
              {duplicados.map(grupo => {
                const [principal, ...resto] = [...grupo].sort((a, b) => {
                  const ua = uso.find(u => u.pessoa.id === a.id)?.total ?? 0;
                  const ub = uso.find(u => u.pessoa.id === b.id)?.total ?? 0;
                  return ub - ua;
                });
                return resto.map(dup => (
                  <div className="lista-linha" key={dup.id}>
                    <span className="lista-texto">
                      <strong>{dup.nome}</strong> → {principal.nome}
                    </span>
                    <span className="lista-nota">
                      {uso.find(u => u.pessoa.id === dup.id)?.total ?? 0} itens a mover
                    </span>
                    <button
                      className="btn btn-outline-navy"
                      disabled={mesclando}
                      onClick={() => { void mesclar(principal, dup); }}
                    >
                      {mesclando ? 'Juntando…' : 'Juntar'}
                    </button>
                  </div>
                ));
              })}
            </div>
          </div>
        )}

        {visiveis.length === 0 ? (
          <div className="card">
            <EmptyState
              message="Ninguém cadastrado ainda"
              hint="Pessoas aparecem sozinhas quando você digita um responsável no plano de ação de um risco — ou você cadastra aqui, com papel, área e capacidade."
              action={{ label: '+ Nova pessoa', onClick: () => setCriando(true) }}
            />
          </div>
        ) : (
          <>
            <section className="card rol links-curtos pessoas-rol" aria-label="Carga por pessoa">
              <div className="rol-colunas" aria-hidden="true">
                <span>Pessoa <span className="pessoas-conta tabular">· {visiveis.length}</span></span>
                <span>Iniciativas</span><span>Tarefas abertas</span><span>Agora</span><span>Carga do mês, em dias de projeto</span>
              </div>
              <ul className="rol-lista">
                {naLista.map(l => (
                  <PessoaLinha
                    key={l.pessoa.id} linha={l} escala={escala}
                    onEditar={() => abrirFicha(l.pessoa)} onDeclararTeto={() => declararCapacidade(l.pessoa)}
                    onVer={aba => verDaPessoa(l.pessoa, aba)}
                  />
                ))}
              </ul>
              {capacidade > 0 && (
                <div className="rol-mais pessoas-time">
                  <b>Time:</b> {formatarNota(alocado)} d neste mês para {formatarNota(capacidade)} d de capacidade declarada,{' '}
                  <b data-alerta={alocado > capacidade || undefined}>{Math.round((alocado / capacidade) * 100)}%</b>
                  {acima.length > 0 && ` · ${plural(acima.length, 'pessoa acima do teto', 'pessoas acima do teto')}`}
                </div>
              )}
              {ociosas.length > 0 && (
                <div className="rol-mais">
                  {plural(ociosas.length, 'pessoa sem iniciativa nem tarefa aberta', 'pessoas sem iniciativa nem tarefa aberta')}
                  {!verSemTrabalho && `: ${ociosas.map(l => l.pessoa.nome).join(', ')}`}
                  {' · '}
                  <button type="button" className="link-ini" aria-expanded={verSemTrabalho} onClick={() => setVerSemTrabalho(v => !v)}>
                    {verSemTrabalho ? 'recolher' : 'ver'}
                  </button>
                </div>
              )}
            </section>
            <FaltamDados
              linha
              itens={[
                { rotulo: 'Capacidade mensal', feitos: ativas.filter(l => l.teto != null).length, total: ativas.length, onAbrir: primeiraSemTeto && (() => declararCapacidade(primeiraSemTeto)) },
                { rotulo: 'Área', feitos: ativas.filter(l => l.pessoa.area.trim()).length, total: ativas.length, onAbrir: primeiraSemArea && (() => abrirFicha(primeiraSemArea)) },
                { rotulo: 'Esforço da iniciativa', feitos: iniciativasAtivas.filter(i => i.esforco_dias != null).length, total: iniciativasAtivas.length, onAbrir: () => onIrPara('iniciativas') },
              ]}
            />
            <p className="bento-sub pessoas-nota">A carga espalha o esforço de cada iniciativa ativa pela janela dela e soma só a fatia deste mês.</p>
          </>
        )}
      </div>

      {dialogoConfirmacao}

      {criando && (
        <PessoaModal erro={error}
          onSalvar={dados => createEntidade('pessoas', dados)}
          onClose={() => setCriando(false)}
        />
      )}

      {editando && (
        <PessoaModal
          key={editando.id}
          pessoa={editando}
          onSalvar={dados => patchEntidade('pessoas', editando.id, dados, editando.version)}
          onExcluir={() => { void excluir(editando); }}
          onClose={() => { setEditando(null); setFocarCapacidade(false); }}
          focarCapacidade={focarCapacidade}
        />
      )}
    </div>
  );
}
