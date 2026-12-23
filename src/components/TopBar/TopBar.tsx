import type { Tab } from '../../types';
import type { ThemePref } from '../../lib/uiPrefs';
import type { EstadoSync } from '../../lib/sincronizacao';
import { gruposCom, grupoDe } from '../NavRail/secoes';
import { LugarDasAcoes } from '../common/AcoesNoTopo';
import { Marca } from '../common/Marca';
import { SeletorTema } from '../common/SeletorTema';

interface TopBarProps {
  /**
   * Destino atual, só para a migalha. O header não navega: entre 761 e 1100px
   * quem navega é o rail recolhido, e abaixo disso a barra inferior.
   */
  tab: Tab;
  /** Estado de sincronização com o servidor, ao lado da data, em todas as abas. */
  sync: EstadoSync;
  /**
   * Identidade autodeclarada e tema. O estado dos dois SUBIU para o `App`.
   *
   * Não por gosto: abaixo de 760px quem navega é a barra inferior, e o chip
   * de autor e o botão de tema passam a morar na folha "Mais". Dois
   * componentes com um `useState` cada dariam duas verdades sobre o mesmo
   * tema — trocar no header não mexeria no que a folha mostra. É o mesmo
   * argumento que já tirou `useTasks` da aba Tarefas.
   */
  autor: string;
  onPedirNome: () => void;
  theme: ThemePref;
  onTheme: (pref: ThemePref) => void;
  /** Abre a paleta de comando (o mesmo que Ctrl/⌘+K). */
  onAbrirPaleta?: () => void;
}

/** "Sexta, 12 de dezembro": o dia da semana sem o "-feira", como no canvas. */
function dataDeHoje(agora = new Date()): string {
  const txt = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const limpo = txt.replace('-feira', '').replace(',', '').replace(/^(\S+) /, '$1, ');
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}

/** Tecla que o sistema da pessoa usa — o rótulo do botão diz a certa. */
const TECLA_PALETA = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

export function TopBar({
  tab, sync, autor, onPedirNome, theme, onTheme, onAbrirPaleta,
}: TopBarProps) {
  // A migalha lê os mesmos destinos do rail e da barra inferior. Com a Triagem
  // sempre incluída: se a aba está aberta, ela existe, e o rótulo tem de vir.
  const atual = gruposCom(true).flatMap(g => g.itens).find(s => s.id === tab);
  const grupo = grupoDe(tab);
  const iniciais = autor.trim().charAt(0).toUpperCase();

  return (
    <header className="app-header">
      <div className="app-header-inner">
        {/* A marca mora no topo do rail — expandido ou recolhido —; aqui ela só
            aparece quando o rail some (≤760px), senão apareceria duas vezes. */}
        <div className="brand">
          <Marca />
          <div className="brand-copy">
            <div className="brand-name">Gestão de Riscos</div>
            <div className="brand-signature">objetivo → tarefa</div>
          </div>
        </div>

        {/* No celular a barra petróleo diz onde se está (a barra inferior só
            marca o ícone); no desktop o destino é o item aceso do rail e o
            kicker da própria página. O nome acessível da seção vale nos dois. */}
        <div className="header-secao" aria-hidden="true">{atual?.label}</div>

        <div className="header-route" aria-label={`Seção atual: ${[grupo, atual?.label].filter(Boolean).join(' · ')}`}>
          <span className="header-data">{dataDeHoje()}</span>
          <div className="sync-status" data-state={sync.state} role="status" aria-live="polite">
            <span className="sync-dot" aria-hidden="true" />
            <span>{sync.label.toLowerCase()}</span>
          </div>
        </div>

        <LugarDasAcoes />

        <div className="header-aside">
          {onAbrirPaleta && (
            <button
              className="btn btn-ghost header-paleta"
              onClick={onAbrirPaleta}
              title="Buscar risco, iniciativa, objetivo, tarefa ou pessoa — e ir para qualquer seção"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
              <span className="header-paleta-texto">Buscar</span>
              <kbd>{TECLA_PALETA}</kbd>
            </button>
          )}
          <button
            className="autor-chip"
            data-vazio={autor ? undefined : 'true'}
            onClick={onPedirNome}
            title={autor
              ? `As suas alterações são registradas como "${autor}". Clique para trocar.`
              : 'Diga quem é você — sem isso as alterações entram no histórico como "não identificado".'}
          >
            {iniciais && <span className="autor-avatar" aria-hidden="true">{iniciais}</span>}
            {/* Em elemento próprio para poder ceder: com reticências quando o
                nome é longo, e fora da vista (mas no nome acessível) entre 761 e
                900px, onde o chip vira só o círculo (layout.css, responsive.css). */}
            <span className="autor-nome">{autor || 'Quem é você?'}</span>
          </button>
          <SeletorTema theme={theme} onTheme={onTheme} />
        </div>
      </div>
    </header>
  );
}
