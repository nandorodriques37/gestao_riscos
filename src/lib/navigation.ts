import type { ModoRisco, Tab } from '../types';
const tabs: Tab[] = ['painel', 'objetivos', 'iniciativas', 'registro', 'tarefas', 'pessoas', 'anotacoes', 'triagem'];
/**
 * Destino e seleção, na URL. `nota` é a página aberta da aba Anotações — o
 * link direto para uma página, como `tarefa` é para um card do quadro — e
 * `notaAbaixo` a da metade de baixo, quando a tela está dividida. `vista` é a
 * leitura que o link pede à aba (hoje, só a Matriz de Iniciativas). `objetivo`
 * é o que o Plano abre ou, em Iniciativas, aquele em que a nova nasce.
 */
export interface AppRoute { tab: Tab; risco: string | null; iniciativa: string | null; tarefa: string | null; objetivo: string | null; recorte: string | null; vista: string | null; nota: string | null; notaAbaixo: string | null }
export function readRoute(hash: string): AppRoute {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  // A Priorização era aba e virou a vista Matriz de Iniciativas: o link antigo continua valendo.
  if (q.get('tab') === 'priorizacao') { q.set('tab', 'iniciativas'); q.set('vista', 'matriz'); }
  const tab = q.get('tab') as Tab;
  return { tab: tabs.includes(tab) ? tab : 'painel', risco: q.get('risco'), iniciativa: q.get('iniciativa'), tarefa: q.get('tarefa'), objetivo: q.get('objetivo'), recorte: q.get('recorte'), vista: q.get('vista'), nota: q.get('nota'), notaAbaixo: q.get('notaAbaixo') };
}
export function routeHash(route: Partial<AppRoute>) {
  const q = new URLSearchParams();
  Object.entries(route).forEach(([key, value]) => { if (value) q.set(key, value); });
  return '#' + q.toString();
}
/**
 * Em que leitura a aba Riscos abre quando um botão leva até ela. O recorte só
 * existe na Tabela, e por isso manda nela; sem recorte vale o que o botão
 * pediu; sem os dois, `null`: fica a última leitura usada.
 */
export function modoAoAbrirRiscos(recorte?: string | null, modo?: ModoRisco): ModoRisco | null {
  return recorte ? 'tabela' : modo ?? null;
}
/**
 * O recorte que a tela está de fato mostrando. Trocar da Tabela para a Fila
 * deixa o recorte na URL (voltar à Tabela o devolve), mas a Fila mostra tudo —
 * e a faixa dizendo "Risco sem tratamento: 12" sobre ela seria mentira.
 */
export function recorteNaTela(route: Pick<AppRoute, 'tab' | 'recorte'>, modo: ModoRisco): string | null {
  return route.tab === 'registro' && modo !== 'tabela' ? null : route.recorte;
}
/**
 * Quem tem rascunho sujo registra um guard. Ele pode abrir um diálogo, então
 * responde por Promise: `window.confirm` bloqueava a thread, o diálogo não.
 *
 * `destino` é para onde a navegação vai, quando quem pergunta sabe. Serve ao
 * guard que só existe para UMA página na tela: com as Anotações divididas,
 * trocar a página de baixo não tira a de cima do lugar, e perguntar a ela
 * seria um diálogo sobre um texto que não sai. Sem destino, todo guard
 * pergunta, como sempre.
 */
export type GuardNavegacao = (destino?: AppRoute) => boolean | Promise<boolean>;
const guards = new Set<GuardNavegacao>();
export function guardNavigation(guard: GuardNavegacao) { guards.add(guard); return () => { guards.delete(guard); }; }
export function temGuard() { return guards.size > 0; }
/** Pergunta um a um e para no primeiro "não": dois diálogos em fila seriam pior que um. */
export async function canNavigate(destino?: AppRoute) {
  for (const guard of [...guards]) if (!(await guard(destino))) return false;
  return true;
}
