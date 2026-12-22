import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as TeclaReact } from 'react';
import { createPortal } from 'react-dom';
import { TASK_STATUSES, type TaskStatus } from '../../types';
import { FILAS, type Fila } from '../../lib/filaTarefas';
import { ATALHO_FILA, ROTULO_FILA } from '../../lib/filaRotulos';
import { lugarDoMenu } from '../../lib/lugarDoMenu';
import { andarNoMenu, itensDoMenu } from '../common/teclasDeMenu';

export interface MoveOption {
  /** Identificador da coluna de destino. */
  id: string;
  label: string;
  /** Tecla que faz o mesmo sem abrir o menu (quando a coluna é a fila). */
  atalho?: string;
}

interface MoveMenuProps {
  options: readonly MoveOption[];
  /** Coluna onde o card está agora — fica desabilitada na lista. */
  currentId: string;
  onMove: (id: string) => void;
  /** Nome da tarefa, para o rótulo acessível do gatilho. */
  taskLabel: string;
  /** Cabeçalho da lista de destinos. */
  titulo?: string;
  /**
   * Segunda seção, "Mudar status". Existe quando as colunas são pessoas: aí o
   * arraste troca o dono, e o status precisa de outro caminho que não seja
   * abrir o modal inteiro.
   */
  status?: { atual: string; onEscolher: (s: TaskStatus) => void };
  /**
   * "Mover para Agora / Próximo / Depois". Existe quando as colunas NÃO são a
   * fila (por status ou por responsável): a fila é a prioridade do app, e
   * tirá-la do menu só porque a coluna é outra obrigaria a abrir o modal.
   */
  fila?: { atual: Fila; onEscolher: (f: Fila) => void };
  /** Motivo de o Agora estar fechado para esta tarefa (ver `SemAgoraContext`). */
  semAgora?: string | null;
}

/** Quanto o gatilho pode andar antes de o painel deixar de apontar para ele. */
const TOLERANCIA_ANCORA = 12;

/**
 * Menu "Mover para" de uma tarefa, na linha e no card. É o caminho de teclado:
 * arrastar exige ponteiro, então toda coluna de destino também precisa estar a um
 * Tab e um Enter de distância. Serve igualmente a quem só prefere não arrastar.
 *
 * O painel sai para o `<body>`: a lista é um contêiner de medida (`rol.css`), e
 * dentro dela o `fixed` mediria a lista em vez da janela.
 */
export function MoveMenu({ options, currentId, onMove, taskLabel, titulo = 'Mover para', status, fila, semAgora }: MoveMenuProps) {
  const [open, setOpen] = useState(false);
  // Coordenadas da janela, medidas com o painel na tela.
  const [lugar, setLugar] = useState<{ left: number; top: number; max?: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);

  // A altura só se sabe com o painel na tela: no toque cada item tem 44px, e a
  // estimativa que havia aqui o jogava para fora do alto da janela.
  useLayoutEffect(() => {
    if (!open) return;
    const botao = triggerRef.current?.getBoundingClientRect();
    const painel = painelRef.current;
    if (!botao || !painel) return;
    const barra = document.querySelector<HTMLElement>('.nav-bottom')?.offsetHeight ?? 0;
    setLugar({ left: botao.right, ...lugarDoMenu(botao, painel.offsetHeight, window.innerHeight, barra) });
    itensDoMenu(painel)[0]?.focus({ preventScroll: true });
    // A altura limitada desta vez não pode entrar na medida da próxima.
    return () => setLugar(null);
  }, [open]);

  function fechar() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  // Fecha ao apontar fora ou no Esc, devolvendo o foco ao gatilho — senão o foco
  // cairia no <body> e a navegação por teclado perderia o lugar.
  //
  // Rolar TAMBÉM fecha, mas só quando o gatilho de fato se moveu: o painel é
  // `fixed` e descolaria do card. Antes qualquer evento de rolagem fechava, e
  // no celular isso o tornava inutilizável — o próprio toque produz alguns
  // pixels de rolagem elástica, então o menu piscava e sumia antes de o dedo
  // chegar a um destino. Comparar a posição resolve sem abrir mão do motivo
  // original.
  useEffect(() => {
    if (!open) return;
    const ancora = triggerRef.current?.getBoundingClientRect();
    // `pointerdown` e não `mousedown`: cobre toque e caneta sem depender do
    // evento de mouse sintético, que nem sempre chega antes do clique.
    const onDown = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!wrapRef.current?.contains(alvo) && !painelRef.current?.contains(alvo)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        fechar();
      }
    };
    const onScroll = () => {
      const agora = triggerRef.current?.getBoundingClientRect();
      if (!ancora || !agora) { setOpen(false); return; }
      const andou = Math.abs(agora.top - ancora.top) > TOLERANCIA_ANCORA
        || Math.abs(agora.left - ancora.left) > TOLERANCIA_ANCORA;
      if (andou) setOpen(false);
    };
    // Redimensionar fecha sempre: as coordenadas foram calculadas contra a
    // viewport antiga, e no celular a barra do navegador aparecendo já é um
    // resize.
    const onResize = () => setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  // Enter num item também é Enter no card, que abriria o modal por cima. O Esc é
  // ouvido no documento, em captura.
  function aoTeclar(e: TeclaReact) {
    e.stopPropagation();
    // O painel mora no fim do <body>: o Tab continua de onde o menu foi aberto.
    if (e.key === 'Tab') { fechar(); return; }
    andarNoMenu(e, painelRef.current);
  }

  function handleMove(id: string) {
    fechar();
    onMove(id);
  }

  function handleFila(f: Fila) {
    fechar();
    fila?.onEscolher(f);
  }

  function handleStatus(s: TaskStatus) {
    fechar();
    status?.onEscolher(s);
  }

  return (
    <div className="move-menu" ref={wrapRef} onClick={e => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        className="move-menu-trigger"
        onClick={() => setOpen(v => !v)}
        onKeyDown={e => e.stopPropagation()}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Mover tarefa: ${taskLabel}`}
        title="Mover"
      >
        ⋯
      </button>
      {open && createPortal(
        <div
          ref={painelRef}
          className="move-menu-panel"
          role="menu"
          aria-label={titulo}
          onKeyDown={aoTeclar}
          // Coordenadas medidas em runtime; a aparência toda vem do CSS.
          style={{ left: lugar?.left, top: lugar?.top, maxHeight: lugar?.max }}
        >
          <div className="move-menu-title">{titulo}</div>
          {options.map(opt => (
            <button
              key={opt.id}
              role="menuitem"
              className="move-menu-item"
              disabled={opt.id === currentId || (opt.id === 'agora' && semAgora != null)}
              onClick={() => handleMove(opt.id)}
            >
              {opt.id === 'agora' && semAgora ? `${opt.label} — ${semAgora}` : opt.label}
              {opt.atalho && <kbd className="move-menu-atalho" aria-hidden="true">{opt.atalho}</kbd>}
            </button>
          ))}
          {fila && (
            <>
              <div className="move-menu-title">Mover para a fila</div>
              {FILAS.map(f => (
                <button
                  key={f}
                  role="menuitem"
                  className="move-menu-item"
                  disabled={f === fila.atual || (f === 'agora' && semAgora != null)}
                  onClick={() => handleFila(f)}
                >
                  {f === 'agora' && semAgora ? `${ROTULO_FILA[f]} — ${semAgora}` : ROTULO_FILA[f]}
                  <kbd className="move-menu-atalho" aria-hidden="true">{ATALHO_FILA[f]}</kbd>
                </button>
              ))}
            </>
          )}
          {status && (
            <>
              <div className="move-menu-title">Mudar status</div>
              {TASK_STATUSES.map(s => (
                <button
                  key={s}
                  role="menuitem"
                  className="move-menu-item"
                  disabled={s === status.atual}
                  onClick={() => handleStatus(s)}
                >
                  {s}
                </button>
              ))}
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
