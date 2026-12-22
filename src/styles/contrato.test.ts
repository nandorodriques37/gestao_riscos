// As regras do CLAUDE.md que o CSS já quebrou uma vez, lidas do próprio CSS.
import { describe, expect, it } from 'vitest';
import { GRAFICO, LARGURA_NOME_PCT } from '../components/IniciativasTab/matriz';

const folhas = import.meta.glob<string>(
  ['./*.css', '../components/**/*.css'], { query: '?raw', import: 'default', eager: true },
);

interface Regra { folha: string; seletor: string; corpo: string }

const regras: Regra[] = Object.entries(folhas).flatMap(([caminho, css]) => {
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...limpo.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({
    folha: caminho.replace('./', ''), seletor: m[1].trim().replace(/\s+/g, ' '), corpo: m[2],
  }));
});

type Rgb = [number, number, number];
const tokens = Object.fromEntries(
  [...folhas['./tokens.css'].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]),
);
/** Resolve o token num tema: segue `var()` e escolhe o lado do `light-dark()`. */
function cor(nome: string, tema: 0 | 1): Rgb {
  const v = tokens[nome];
  const alias = /^var\((--[\w-]+)\)$/.exec(v);
  if (alias) return cor(alias[1], tema);
  const lado = /^light-dark\(\s*(#\w{6})\s*,\s*(#\w{6})\s*\)$/.exec(v)?.[tema + 1] ?? /^#\w{6}$/.exec(v)?.[0];
  if (!lado) throw new Error(`${nome} não é cor: ${v}`);
  return [1, 3, 5].map(i => parseInt(lado.slice(i, i + 2), 16)) as Rgb;
}
const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const lum = (c: Rgb) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
function contraste(a: Rgb, b: Rgb): number {
  const [alto, baixo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (alto + 0.05) / (baixo + 0.05);
}
/** Aproxima o `color-mix` em sRGB: em tinta de até 24% a diferença para oklab não passa de 0,1. */
const tingir = (c: Rgb, base: Rgb, parte: number) => c.map((v, i) => v * parte + base[i] * (1 - parte)) as Rgb;
const TEMAS = [['claro', 0], ['escuro', 1]] as const;
/** O token que a regra dá a uma propriedade: `ler(corpo, 'color')` → `--ink-1`. */
const ler = (corpo: string, prop: string) => new RegExp(`(?:^|[;\\s])${prop}:\\s*var\\((--[\\w-]+)\\)`).exec(corpo)?.[1];
const corpoDe = (seletor: string) => regras.filter(r => r.seletor.split(',').some(x => x.trim() === seletor)).map(r => r.corpo).join(';');

describe('o cinza mais claro não escreve texto', () => {
  it('--ink-4 como cor de texto só em controle desabilitado', () => {
    const fora = regras
      .filter(r => /(^|;)\s*color:\s*var\(--(ink-4|ink-subtle|viz-axis)\)/.test(r.corpo))
      .filter(r => !r.seletor.includes(':disabled'))
      .map(r => `${r.folha}: ${r.seletor}`);
    expect(fora).toEqual([]);
  });
});

describe('o laranja cheio não escreve texto corrido', () => {
  // `--alerta` passa 3:1, que é a régua do texto grande; abaixo dela é `--alerta-texto`.
  const GRANDE = ['--fs-xl', '--fs-2xl', '--fs-num', '--fs-num-lg', '--fs-display'];

  it('--alerta como cor de texto só em cifra de 21px ou mais, no título e em glifo', () => {
    const fora = regras
      .filter(r => ler(r.corpo, 'color') === '--alerta')
      .filter(r => !GRANDE.includes(ler(r.corpo, 'font-size') ?? '') && !/^\.page-title em$|::(before|after)$/.test(r.seletor))
      .map(r => `${r.folha}: ${r.seletor}`);
    expect(fora).toEqual([]);
  });
});

describe('um primitivo por papel', () => {
  it('a faixa de grupo e o "Faltam dados" são desenhados só em primitives.css', () => {
    const copias = regras
      .filter(r => r.folha !== 'primitives.css')
      .filter(r => r.seletor.split(',').some(s => /^\.(faixa-grupo|faltam-dados)[\w-]*$/.test(s.trim())))
      .map(r => `${r.folha}: ${r.seletor}`);
    expect(copias).toEqual([]);
  });

  it('o tile de KPI é desenhado só em layout.css e, no celular, em responsive.css', () => {
    // base.css entra pelo algarismo tabular, que é uma regra só para toda cifra.
    const copias = regras
      .filter(r => !['layout.css', 'responsive.css', 'base.css'].includes(r.folha) && /\.kpi-(strip|card|body|value|label)\b/.test(r.seletor))
      .map(r => `${r.folha}: ${r.seletor}`);
    expect(copias).toEqual([]);
  });
});

describe('a Matriz e a conta dos nomes medem o mesmo gráfico', () => {
  // `nomesQueCabem` roda sobre o menor gráfico com nomes: se o CSS mostrasse os
  // nomes num menor, ou mudasse a altura, eles cairiam uns sobre os outros.
  const css = folhas['../components/IniciativasTab/iniciativas.css'];

  it('abaixo da largura da conta, os nomes não aparecem; e a altura é a mesma', () => {
    expect(css).toContain(`@container matriz (max-width: ${GRAFICO.largura - 1}px) { .matriz-rotulo { display: none; } }`);
    expect(corpoDe('.matriz-quadro')).toContain(`grid-template-rows: ${GRAFICO.altura}px`);
    expect(corpoDe('.matriz-rotulo')).toContain(`width: ${LARGURA_NOME_PCT}%`);
  });
});

describe('um topo só para todas as abas', () => {
  const telas = import.meta.glob<string>(
    ['../App.tsx', '../components/**/*.tsx', '!../components/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true },
  );
  /** Seletor nu do cabeçalho; dentro de `.tarefas-page` e afins é ajuste local. */
  const NU = /^\.page-(bar|kicker|title|linha|subtitle|acoes|vistas|botoes)$/;

  it('só o CabecalhoAba escreve o cabeçalho', () => {
    const fora = Object.entries(telas)
      .filter(([, tsx]) => /page-(bar|kicker|title|linha|subtitle|acoes|vistas|botoes)\b/.test(tsx))
      .map(([caminho]) => caminho.split('/').pop());
    expect(fora).toEqual(['CabecalhoAba.tsx']);
  });

  it('o cabeçalho é desenhado em layout.css e, no celular e no papel, em responsive.css', () => {
    const fora = regras
      .filter(r => !['layout.css', 'responsive.css'].includes(r.folha))
      .filter(r => r.seletor.split(',').some(s => NU.test(s.trim())))
      .map(r => `${r.folha}: ${r.seletor}`);
    expect(fora).toEqual([]);
  });

  it('no celular o "Cancelar" do formulário sai: quem fecha é o ×', () => {
    const rodapes = Object.entries(telas).filter(([, tsx]) => tsx.includes('modal-footer-actions') && tsx.includes('>Cancelar</button>'));
    const sem = rodapes
      .filter(([, tsx]) => [...tsx.matchAll(/<button[^\n]*>Cancelar<\/button>/g)].some(b => !b[0].includes('modal-cancelar')))
      .map(([caminho]) => caminho.split('/').pop());
    expect(rodapes.length).toBeGreaterThan(0);
    expect(sem).toEqual([]);
    expect(regras.filter(r => r.seletor === '.modal-cancelar' && /display:\s*none/.test(r.corpo))).toHaveLength(1);
  });

  it('no celular o "⋯" aparece mesmo quando a ação é uma só', () => {
    // Quantas classes, atributos e estados o seletor pesa; `:where()` não pesa.
    const peso = (s: string) => (s.replace(/:where\([^)]*\)/g, '').match(/[.[]|(?<!:):(?!:)/g) ?? []).length;
    const gatilho = (exibe: RegExp) => regras
      .filter(r => exibe.test(r.corpo))
      .flatMap(r => r.seletor.split(',').map(s => ({ folha: r.folha, seletor: s.trim() })))
      .filter(r => /\.menu-acoes-gatilho$/.test(r.seletor));
    const mostra = gatilho(/display:\s*inline-flex/).filter(r => r.folha === 'responsive.css');
    const esconde = gatilho(/display:\s*none/);
    expect(mostra).toHaveLength(1);
    expect(esconde.length).toBeGreaterThan(0);
    for (const r of esconde) expect(peso(r.seletor), r.seletor).toBeLessThanOrEqual(peso(mostra[0].seletor));
  });

  it('a faixa "Comece por aqui" é desenhada só em primitives.css', () => {
    const fora = regras
      .filter(r => r.folha !== 'primitives.css' && /\.insight\b/.test(r.seletor))
      .map(r => `${r.folha}: ${r.seletor}`);
    expect(fora).toEqual([]);
  });
});

describe('o nome do grupo nunca vira coluna de letras', () => {
  it('a faixa quebra em duas linhas antes de espremer o nome', () => {
    expect(corpoDe('.faixa-grupo')).toMatch(/flex-wrap:\s*wrap/);
  });
});

describe('contraste do texto, calculado dos tokens', () => {
  it.each(TEMAS)('tinta 1, 2 e 3 sobre os três planos, no %s', (_nome, tema) => {
    for (const tinta of ['--ink-1', '--ink-2', '--ink-3']) {
      for (const plano of ['--surface-0', '--surface-1', '--surface-2']) {
        expect(contraste(cor(tinta, tema), cor(plano, tema)), `${tinta} sobre ${plano}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(TEMAS)('o número sobre a faixa de criticidade cheia, no %s', (_nome, tema) => {
    for (const t of ['baixo', 'medio', 'alto', 'critico', 'null']) {
      expect(contraste(cor(`--on-tier-${t}`, tema), cor(`--tier-${t}`, tema)), t).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(TEMAS)('a palavra da etiqueta sobre o próprio fundo tingido, no %s', (_nome, tema) => {
    for (const b of ['atencao', 'ok', 'risco']) {
      const c = cor(`--badge-${b}`, tema);
      expect(contraste(c, tingir(c, cor('--bg-surface', tema), 0.13)), b).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(TEMAS)('a marca lateral aparece sobre o cartão e a faixa, no %s', (_nome, tema) => {
    for (const marca of ['--brand-core', '--alerta', '--camada-objetivo', '--camada-iniciativa', '--camada-risco', '--camada-trabalho']) {
      for (const plano of ['--surface-1', '--surface-2']) {
        expect(contraste(cor(marca, tema), cor(plano, tema)), `${marca} sobre ${plano}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it.each(TEMAS)('a pontuação escrita na célula do mapa de calor, no %s', (_nome, tema) => {
    const tinta = ler(corpoDe('.heatmap-score'), 'color')!;
    for (const t of ['baixo', 'medio', 'alto', 'critico']) {
      const celula = tingir(cor(`--tier-${t}`, tema), cor('--bg-surface', tema), 0.24);
      expect(contraste(cor(tinta, tema), celula), t).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('sobre a faixa cheia, a tinta é a da faixa', () => {
  // Branco sobre o roxo claro do "baixo" media 1,9:1: a tinta muda de lado no meio da escala.
  it('toda marca preenchida com --tier-* declara o --on-tier-* do mesmo degrau', () => {
    const errados = regras
      .filter(r => /^\.stack-seg\b/.test(r.seletor))
      .flatMap(r => {
        const faixa = /--c:\s*var\(--tier-(\w+)\)/.exec(r.corpo)?.[1];
        return faixa && !new RegExp(`(color|--on-c):\\s*var\\(--on-tier-${faixa}\\)`).test(r.corpo) ? [r.seletor] : [];
      });
    expect(errados).toEqual([]);
  });
});

describe('a escala de criticidade só veste criticidade', () => {
  // Já foi semáforo; virou uma cor só. Quem a usava para dizer "melhorou",
  // "atrasou" ou "passou do teto" ficou roxo, sem sentido e sem contraste.
  it('--tier-baixo a --tier-critico só em seletor da própria faixa', () => {
    const errados = regras
      .filter(r => /var\(--tier-(baixo|medio|alto|critico)\)/.test(r.corpo) && !/data-(tier|serie)=/.test(r.seletor))
      .map(r => r.seletor);
    expect(errados).toEqual([]);
  });

  it('a cor da faixa é de marca gráfica, nunca do texto', () => {
    const comFaixa = new Set(regras
      .filter(r => /--c:\s*var\(--tier-(baixo|medio|alto|critico)\)/.test(r.corpo))
      .flatMap(r => r.seletor.split(',').map(x => /^\.[\w-]+/.exec(x.trim())?.[0] ?? '')));
    const errados = regras
      .filter(r => /(^|[;{\s])color:\s*var\(--c\b/.test(r.corpo) && comFaixa.has(/^\.[\w-]+/.exec(r.seletor)?.[0] ?? ''))
      .map(r => r.seletor);
    expect(errados).toEqual([]);
  });
});

describe('o número se lê sobre o próprio fundo', () => {
  it.each(TEMAS)('em toda fatia de quem é dono das iniciativas, no %s', (_nome, tema) => {
    const lider = corpoDe(".concentracao-fatia[data-posicao='0']");
    expect(contraste(cor(ler(lider, 'color')!, tema), cor(ler(lider, '--c')!, tema)), 'quem tem mais').toBeGreaterThanOrEqual(4.5);
    // As outras levam a mesma cor, tingida; a sem dono não tem fundo próprio.
    const fatia = corpoDe('.concentracao-fatia');
    const [, base, parte] = /--c:\s*color-mix\(in oklab, var\((--[\w-]+)\) (\d+)%/.exec(fatia)!;
    const tingido = tingir(cor(base, tema), cor('--bg-surface', tema), Number(parte) / 100);
    expect(contraste(cor(ler(fatia, 'color')!, tema), tingido), 'as outras').toBeGreaterThanOrEqual(4.5);
    expect(contraste(cor(ler(corpoDe('.concentracao-fatia[data-sem-dono]'), 'color')!, tema), cor('--bg-surface', tema)), 'sem dono').toBeGreaterThanOrEqual(4.5);
  });

  it.each(TEMAS)('na Matriz: o número do ponto e o nome do ganho rápido, no %s', (_nome, tema) => {
    const ponto = corpoDe('.matriz-ponto');
    expect(contraste(cor(ler(ponto, 'color')!, tema), cor(ler(ponto, 'background')!, tema)), 'ponto').toBeGreaterThanOrEqual(4.5);
    // Os dois escrevem sobre a própria cor, tingida: a região do gráfico e a etiqueta da fila.
    for (const [texto, fundo] of [[".matriz-quad[data-quadrante='qw']", '.matriz-ganho'], ['.matriz-etiqueta', '.matriz-etiqueta']]) {
      const [, tinta, parte] = /color-mix\(in oklab, var\((--[\w-]+)\) (\d+)%/.exec(corpoDe(fundo))!;
      const tingido = tingir(cor(tinta, tema), cor('--bg-surface', tema), Number(parte) / 100);
      expect(contraste(cor(ler(corpoDe(texto), 'color')!, tema), tingido), texto).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(TEMAS)('na contagem do trilho, ativa ou não, no %s', (_nome, tema) => {
    const parado = ler(corpoDe('.nav-rail .rail-item-count'), 'color')!;
    const ativo = ler(corpoDe(".nav-rail .rail-item[data-ativo='true'] .rail-item-count:not([data-alarme])"), 'color') ?? parado;
    expect(contraste(cor(parado, tema), cor('--rail-bg', tema)), 'parado').toBeGreaterThanOrEqual(4.5);
    expect(contraste(cor(ativo, tema), cor('--rail-ativo', tema)), 'ativo').toBeGreaterThanOrEqual(4.5);
  });
});

describe('o que está por cima é mais claro que o fundo', () => {
  // No escuro o botão escolhido era mais fundo que o trilho, e o card do Quadro
  // mais fundo que a coluna: o olho lia o escolhido como desligado.
  it.each(TEMAS)('o segmento escolhido sobre o trilho e o cartão sobre a coluna, no %s', (_nome, tema) => {
    expect(lum(cor('--segmento-ativo', tema))).toBeGreaterThan(lum(cor('--trilho', tema)));
    expect(lum(cor('--surface-1', tema))).toBeGreaterThan(lum(cor('--poco', tema)));
  });

  it('todo controle segmentado marca o escolhido do mesmo jeito', () => {
    for (const s of ['.filter-pill.active', '.view-toggle button.active', '.density-toggle button.active', ".seletor-tema-opcao[aria-checked='true']"]) {
      expect(ler(corpoDe(s), 'background'), s).toBe('--segmento-ativo');
    }
    expect(ler(corpoDe('.kanban-column'), 'background')).toBe('--poco');
  });

  it.each(TEMAS)('o texto continua legível nesses planos, no %s', (_nome, tema) => {
    const pares = [
      ['--ink-1', '--segmento-ativo'], ['--ink-2', '--trilho'], ['--ink-3', '--trilho'], ['--ink-2', '--poco'], ['--ink-3', '--poco'],
      ['--alerta-texto', '--poco'], ['--alerta-texto', '--alerta-fundo'], ['--ink-1', '--faltam-fundo'], ['--ink-3', '--faltam-fundo'],
      ['--rail-bg', '--acao-no-topo'], ['--rail-ink-3', '--rail-bg'], ['--rail-alarme-ink', '--rail-bg'],
    ];
    for (const [tinta, plano] of pares) expect(contraste(cor(tinta, tema), cor(plano, tema)), `${tinta} sobre ${plano}`).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cor('--sync-ok-no-topo', tema), cor('--rail-bg', tema)), 'ponto de gravado').toBeGreaterThanOrEqual(3);
  });
});

describe('o campo ativo não cobre o próprio nome', () => {
  // O rótulo mora a 4px do campo: anel com vão, ou um segundo anel por fora, passa por cima dele.
  it('o anel do campo encosta na borda', () => {
    const doCampo = regras.filter(r => /^:is\(input.*textarea\):focus-visible$/.test(r.seletor));
    expect(doCampo).toHaveLength(1);
    expect(doCampo[0].corpo).toMatch(/outline-offset:\s*-1px/);
  });

  it('campo nenhum desenha um segundo anel', () => {
    const fora = regras.filter(r => /:focus/.test(r.seletor) && /box-shadow:\s*0 0 0/.test(r.corpo)).map(r => `${r.folha}: ${r.seletor}`);
    expect(fora).toEqual([]);
  });

  it('o rótulo tem a linha dele, para o respiro de baixo valer', () => {
    expect(corpoDe('.modal-field-label')).toMatch(/display:\s*block/);
  });
});
