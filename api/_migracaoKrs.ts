// O indicador único do objetivo vira o KR 1 dele.
//
// Antes dos resultados-chave, cada objetivo carregava um número só, em colunas
// próprias (`indicador`, `unidade`, `baseline`, `meta`, `prazo`), e as leituras
// apontavam só para o objetivo. Esta rotina copia esse número para uma linha
// de `krs` e liga as leituras a ela. NADA é apagado: as colunas do objetivo
// continuam onde estão.
//
// Roda sob marca em `migracoes`, como a unificação do trabalho: sem ela, um KR
// 1 excluído de propósito voltaria na requisição seguinte. Interrompida no
// meio, a segunda passada completa sem duplicar (o insert pula objetivo que já
// tem KR; o update só toca leitura sem KR).
import type { Sql } from './_db.js';

export const MARCA_KRS = 'krs_do_indicador_v1';

export interface ResultadoKrs {
  jaExecutada: boolean;
  krsCriados: number;
  leiturasLigadas: number;
}

export async function krsDoIndicador(sql: Sql): Promise<ResultadoKrs> {
  await sql(`
    create table if not exists migracoes (
      nome text primary key,
      em   timestamptz not null default now()
    )
  `);
  const marca = await sql('select 1 from migracoes where nome = $1', [MARCA_KRS]);
  if (marca.length > 0) return { jaExecutada: true, krsCriados: 0, leiturasLigadas: 0 };

  // Só objetivo que tem ALGUM número: indicador escrito, baseline, meta ou
  // leitura. O que não tem nada fica sem KR — e a revisão cobra "Completar KR"
  // em vez de exibir um KR vazio inventado aqui.
  //
  // O ponto de partida da trilha é a primeira leitura; sem leitura, o dia em
  // que o objetivo foi criado. É a régua que o canvas do Plano usou ("44 em
  // 26/09 · esperado hoje 41,3").
  const criados = await sql(`
    insert into krs (objetivo_id, position, titulo, unidade, baseline, meta, inicio, prazo)
    select
      o.id,
      0,
      o.indicador,
      o.unidade,
      o.baseline,
      o.meta,
      coalesce(
        (select min(m.data) from medicoes m where m.objetivo_id = o.id and m.data is not null),
        o.created_at::date
      ),
      o.prazo
    from objetivos o
    where not exists (select 1 from krs k where k.objetivo_id = o.id)
      and (
        trim(o.indicador) <> ''
        or o.baseline is not null
        or o.meta is not null
        or exists (select 1 from medicoes m where m.objetivo_id = o.id)
      )
    returning id
  `);

  const ligadas = await sql(`
    update medicoes m
       set kr_id = (
         select k.id from krs k
          where k.objetivo_id = m.objetivo_id
          order by k.position asc, k.created_at asc
          limit 1
       )
     where m.kr_id is null
       and exists (select 1 from krs k where k.objetivo_id = m.objetivo_id)
    returning m.id
  `);

  await sql('insert into migracoes (nome) values ($1) on conflict (nome) do nothing', [MARCA_KRS]);
  return { jaExecutada: false, krsCriados: criados.length, leiturasLigadas: ligadas.length };
}
