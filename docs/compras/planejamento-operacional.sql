create function public.compras_reposicao_operacional(p_filial text,p_data_base date) returns jsonb language plpgsql stable security definer set search_path=pg_catalog set statement_timeout='25s' as $fn$
declare dados jsonb; metas jsonb; permitidas text[]:=public.compras_minhas_filiais(); p_codigos text[]:=null;
begin
 if (p_filial=any(permitidas) or (p_filial='REDE' and cardinality(permitidas)=6)) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 if p_data_base is distinct from (now() at time zone 'America/Campo_Grande')::date then raise exception 'Data-base inválida'; end if;
 with filiais as (
 select * from (values ('BDS','Bandeirantes',0),('CG','Campo Grande',1),('RIO','Rio Verde',2),('CX','Coxim',3),('PG','Pedro Gomes',4),('AN','Anastácio',5)) f(codigo,nome,ordem)
), abc_materializado as materialized (
 select a.produto_cod,a.loja,a.qtde_90d,a.venda_90d,a.custo_90d
 from painel.mv_abc_janelas a join filiais f on f.nome=a.loja
 where a.data_fim=p_data_base-1
), abc_janela as (
 select coalesce((select c.valor::integer from painel.config c where c.chave='abc_janela_dias'),90) dias
), abc_bruto as materialized (
 select v.produto_cod,f.nome loja,sum(v.qtde) qtde_90d,
 case when bool_or(v.vda_bruta is null) then null::numeric else sum(v.vda_bruta) end venda_90d,
 case when bool_or(v.custo_medio is null) then null::numeric else sum(v.custo_medio) end custo_90d,
 bool_or(v.data=p_data_base-1) tem_dia_fechado
 from painel.vendas v join filiais f on f.codigo=v.filial cross join abc_janela j
 where not exists(select 1 from abc_materializado)
   and v.visao='saida' and not v.dev
   and v.data>=p_data_base-j.dias and v.data<p_data_base
 group by v.produto_cod,f.nome
), abc_bruto_lojas as (
 select b.loja from abc_bruto b group by b.loja having bool_or(b.tem_dia_fechado)
), abc_fonte as materialized (
 select a.produto_cod,a.loja,a.qtde_90d,a.venda_90d,a.custo_90d from abc_materializado a
 union all
 select b.produto_cod,b.loja,b.qtde_90d,b.venda_90d,b.custo_90d
 from abc_bruto b join abc_bruto_lojas l using(loja)
), catalogo as materialized (
 select p.produto_cod,p.descricao,p.marca,p.fornecedor,p.grupo_subgrupo,p.linha
 from painel.produtos p where p.linha between 1 and 4 and p.grupo_subgrupo is not null
 and not exists(select 1 from public.otb_classificacao_complementar_produto c where c.produto_cod=p.produto_cod and c.categoria='fora_otb')
 and (p_codigos is null or p.produto_cod=any(p_codigos))
), vendas as (
 select a.produto_cod,sum(a.qtde_90d) qtd,sum(a.venda_90d) venda,sum(a.custo_90d) custo
 from abc_fonte a join catalogo c using(produto_cod)
 where (p_filial='REDE' or a.loja=case p_filial when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande' when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim' when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end)
 group by a.produto_cod having sum(a.qtde_90d)>0
), estoque as materialized (
 select e.produto_cod,case when count(*) filter(where e.qtde is null)>0 then null else sum(e.qtde) end qtd
 from painel.estoque e join vendas v using(produto_cod) where p_filial='REDE' or e.filial=p_filial group by e.produto_cod
), pedidos as materialized (
 select o.produto_codigo,sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado') not in ('Segurar','Cancelar')) pendente,
 sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado')='Segurar') segurado
 from painel.alex_pedidos_em_aberto o join vendas v on v.produto_cod=o.produto_codigo
 left join public.compras_pedido_decisoes d on d.loja=o.loja and d.pedido=o.pedido and d.produto_codigo=o.produto_codigo
 where (p_filial='REDE' or o.filial_nf=p_filial) and o.quantidade_pendente>0 group by o.produto_codigo
), internos as materialized (
 select x.produto_codigo,sum(case when p_filial='REDE' or i.filial=p_filial then x.quantidade
 when i.filial='REDE' and jsonb_typeof(x.rateio_filiais)='array' and jsonb_array_length(x.rateio_filiais)=6 then
 case when (x.rateio_filiais->>(array_position(array['BDS','CG','RIO','CX','PG','AN']::text[],p_filial)-1)) ~ '^[0-9]+$' then (x.rateio_filiais->>(array_position(array['BDS','CG','RIO','CX','PG','AN']::text[],p_filial)-1))::numeric else 0 end else 0 end) qtd
 from painel.gestao_pedido_interno i join public.compras_cotacao_rascunhos q on q.id=i.cotacao_id
 cross join lateral jsonb_to_recordset(q.itens) x(produto_codigo text,quantidade numeric,rateio_filiais jsonb)
 join vendas v on v.produto_cod=x.produto_codigo
 where exists(select 1 from painel.gestao_pedido_revisoes r where r.id=i.revisao_id and r.estado='AGUARDANDO_VERBA' and r.id=(select max(r2.id) from painel.gestao_pedido_revisoes r2 where r2.cotacao_id=i.cotacao_id))
 and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=i.cotacao_id)
 and (p_filial='REDE' or i.filial in (p_filial,'REDE'))
 group by x.produto_codigo
), ultima_compra as (
 select c.produto_cod,max(c.data) dia from painel.compras c join vendas v using(produto_cod) where c.tipo='cpa' and c.dev=false and c.operacao='COMPRA DE MERCADORIA' group by c.produto_cod
), custos as materialized (
 select c.produto_cod,sum(c.valor)/nullif(sum(c.qtde),0) ultimo_custo from painel.compras c join ultima_compra u on u.produto_cod=c.produto_cod and u.dia=c.data
 where c.tipo='cpa' and c.dev=false and c.operacao='COMPRA DE MERCADORIA' group by c.produto_cod
), local_estoque as (
 select e.produto_cod,e.filial,case when count(*) filter(where e.qtde is null)>0 then null else sum(e.qtde) end qtd from painel.estoque e join vendas v using(produto_cod) group by 1,2
), local_abc as (
 select a.produto_cod,f.codigo filial,sum(a.qtde_90d) qtd from abc_fonte a join vendas v using(produto_cod) join filiais f on f.nome=a.loja group by 1,2
), local_pedidos as (
 select o.produto_codigo,o.filial_nf filial,sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado') not in ('Segurar','Cancelar')) pendente,sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado')='Segurar') segurado
 from painel.alex_pedidos_em_aberto o join vendas v on v.produto_cod=o.produto_codigo left join public.compras_pedido_decisoes d on d.loja=o.loja and d.pedido=o.pedido and d.produto_codigo=o.produto_codigo where o.quantidade_pendente>0 group by 1,2
), local_internos as (
 select x.produto_codigo,f.codigo filial,
 case when count(*) filter(where i.filial='REDE' and (jsonb_typeof(x.rateio_filiais) is distinct from 'array' or (case when jsonb_typeof(x.rateio_filiais)='array' then jsonb_array_length(x.rateio_filiais)<>6 else true end) or coalesce(x.rateio_filiais->>f.ordem,'') !~ '^[0-9]+$'))>0 then null
 else sum(case when i.filial=f.codigo then x.quantidade when i.filial='REDE' and coalesce(x.rateio_filiais->>f.ordem,'') ~ '^[0-9]+$' then (x.rateio_filiais->>f.ordem)::numeric else 0 end) end qtd
 from painel.gestao_pedido_interno i join public.compras_cotacao_rascunhos q on q.id=i.cotacao_id cross join lateral jsonb_to_recordset(q.itens) x(produto_codigo text,quantidade numeric,rateio_filiais jsonb) join vendas v on v.produto_cod=x.produto_codigo join filiais f on i.filial in (f.codigo,'REDE')
 where exists(select 1 from painel.gestao_pedido_revisoes r where r.id=i.revisao_id and r.estado='AGUARDANDO_VERBA' and r.id=(select max(r2.id) from painel.gestao_pedido_revisoes r2 where r2.cotacao_id=i.cotacao_id)) and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=i.cotacao_id) group by 1,2
), local_fontes as materialized (
 select f.codigo,exists(select 1 from painel.estoque e where e.filial=f.codigo and (e.atualizado_em at time zone 'America/Campo_Grande')::date=p_data_base) and exists(select 1 from abc_fonte a where a.loja=f.nome) atual from filiais f
), local_detalhe as materialized (
 select v.produto_cod,jsonb_agg(jsonb_build_array(f.codigo,case when lf.atual then case when e.produto_cod is null then 0 else e.qtd end end,coalesce(o.pendente,0),coalesce(o.segurado,0),case when i.produto_codigo is null then 0 else i.qtd end,case when lf.atual then coalesce(a.qtd,0) end) order by f.ordem) filiais
 from vendas v cross join filiais f join local_fontes lf on lf.codigo=f.codigo left join local_estoque e on e.produto_cod=v.produto_cod and e.filial=f.codigo left join local_abc a on a.produto_cod=v.produto_cod and a.filial=f.codigo left join local_pedidos o on o.produto_codigo=v.produto_cod and o.filial=f.codigo left join local_internos i on i.produto_codigo=v.produto_cod and i.filial=f.codigo group by 1
), curva_margem as (
 select a.produto_cod,f.codigo filial,sum(a.venda_90d-a.custo_90d) margem
 from abc_fonte a join filiais f on f.nome=a.loja
 group by 1,2 having sum(a.qtde_90d)>0 and count(*) filter(where a.venda_90d is null or a.custo_90d is null)=0 and sum(a.venda_90d-a.custo_90d)>0
), curva_acum as (
 select m.*,sum(margem) over(partition by filial) total,
 sum(margem) over(partition by filial order by margem desc range between unbounded preceding and current row) acumulado
 from curva_margem m
), curvas_locais as materialized (
 select a.produto_cod,jsonb_object_agg(a.filial,case when a.acumulado/nullif(a.total,0)<=0.8 then 'A' when a.acumulado/nullif(a.total,0)<=0.95 then 'B' else 'C' end) curvas
 from curva_acum a join vendas v using(produto_cod) group by 1
), itens as (
 select c.*,case when e.produto_cod is null then 0 else e.qtd end estoque_qtde,coalesce(o.pendente,0) pedido_pendente_qtde,
 coalesce(o.segurado,0) pedido_segurado,coalesce(i.qtd,0) pedido_interno,
 ld.filiais detalhe_filiais,coalesce(cl.curvas,'{}'::jsonb) curvas_filiais,v.qtd venda_qtde_90d,v.venda venda_valor_90d,v.custo cmv_90d,k.ultimo_custo,v.venda/nullif(v.qtd,0) preco_venda_medio
 from catalogo c join vendas v using(produto_cod) join local_detalhe ld using(produto_cod) left join curvas_locais cl using(produto_cod) left join estoque e using(produto_cod) left join pedidos o on o.produto_codigo=c.produto_cod
 left join internos i on i.produto_codigo=c.produto_cod left join custos k using(produto_cod)
), foto as (
 select count(distinct filial) filiais,max(atualizado_em) atualizado from painel.estoque where (p_filial='REDE' or filial=p_filial) and (atualizado_em at time zone 'America/Campo_Grande')::date=p_data_base
), cobertura as (
 select count(distinct loja) lojas from abc_fonte where (p_filial='REDE' or loja=case p_filial when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande' when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim' when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end)
)
select jsonb_build_object('base',p_data_base,'filial',p_filial,'estoque_atualizado',foto.atualizado,'estoque_filiais',foto.filiais,'abc_filiais',cobertura.lojas,'pedidos_atualizado',(select max(ultima_atualizacao) from painel.alex_pedidos_em_aberto_estado),'pedidos_base',(select max((ultima_atualizacao at time zone 'America/Campo_Grande')::date) from painel.alex_pedidos_em_aberto_estado),
 'itens',coalesce((select jsonb_agg((to_jsonb(itens)-'venda_valor_90d'-'cmv_90d'-'preco_venda_medio'-'detalhe_filiais'-'curvas_filiais') || jsonb_build_object('detalhe_filiais',case when cardinality(permitidas)=6 then detalhe_filiais else null end,'curvas_filiais',case when cardinality(permitidas)=6 then curvas_filiais else null end,'abc_operacional',curvas_filiais->>p_filial) order by produto_cod) from itens),'[]'::jsonb)) into dados from foto cross join cobertura;
 with pos as (with cadastro as (
    select p.produto_cod, p.grupo_subgrupo,
           case when c.categoria = 'fora_otb' then -1
                when c.categoria = 'linha' then c.linha
                when p.linha in (1,2,3,4) then p.linha
                else 0 end as linha
    from painel.produtos p
    left join public.otb_classificacao_complementar_produto c on c.produto_cod = p.produto_cod
  ),
  estoques as (
    select c.linha, c.grupo_subgrupo,
           case when count(*) filter (where e.valor is null) > 0 then null::numeric
                else sum(e.valor) end as estoque_custo,
           count(distinct e.produto_cod) as sku_count
    from painel.estoque e
    join cadastro c on c.produto_cod = e.produto_cod
    group by c.linha, c.grupo_subgrupo
  ),
  vendas_sku as materialized (
    select v.produto_cod, sum(v.custo_medio) as custo,
           bool_or(v.custo_medio is null) as custo_incompleto
    from painel.vendas v
    where v.visao = 'saida'
      and v.data >= p_data_base - 90 and v.data < p_data_base
    group by v.produto_cod
  ),
  vendas_90d as (
    select coalesce(c.linha, 0) as linha,
           coalesce(c.grupo_subgrupo, 'SEM CADASTRO') as grupo_subgrupo,
           case when bool_or(v.custo_incompleto) then null::numeric
                else sum(v.custo) end as cmv_90d
    from vendas_sku v
    left join cadastro c on c.produto_cod = v.produto_cod
    group by coalesce(c.linha, 0), coalesce(c.grupo_subgrupo, 'SEM CADASTRO')
  ),
  foto as (select max(e.atualizado_em) as atualizacao from painel.estoque e)
  select coalesce(e.linha, v.linha) as linha,
         coalesce(e.grupo_subgrupo, v.grupo_subgrupo) as grupo_subgrupo,
         case when e.grupo_subgrupo is null then 0::numeric else e.estoque_custo end as estoque_custo,
         case when v.grupo_subgrupo is null then 0::numeric else v.cmv_90d end as cmv_90d,
         coalesce(e.sku_count, 0)::bigint as sku_count,
         f.atualizacao as ultima_atualizacao
  from estoques e
  full join vendas_90d v on v.linha = e.linha and v.grupo_subgrupo = e.grupo_subgrupo
  cross join foto f
  order by coalesce(e.linha, v.linha), coalesce(e.grupo_subgrupo, v.grupo_subgrupo)), abc as (with custo_proprio as (
    select c.dimensao as produto_cod, c.valor as custo_extra_unidade
    from public.compras_dashboard_config_237 c
    where c.grupo = 'producao_referencia'
      and c.codigo = 'producao_custo_extra_un_' || c.dimensao
      and c.competencia is null
      and c.versao = '2.3.7'
      and c.situacao in ('referencia','homologado')
      and c.origem_aba = 'Produção Própria'
      and c.valor >= 0
  ), fonte as (
    select a.produto_cod, a.grupo_subgrupo, a.loja,a.qtde_90d,a.venda_90d,
      a.custo_90d,a.qtde_base_aa,a.qtde_prox_aa,a.venda_prox_aa,
      a.custo_prox_aa,a.data_fim
    from painel.mv_abc_janelas a
    where left(a.grupo_subgrupo,2) in ('1.','2.','3.','4.')
      and a.data_fim <= p_data_base
  ), por_sku as (
    select f.produto_cod,f.grupo_subgrupo,
      sum(f.qtde_90d) as d,
      sum(f.venda_90d) as e,
      sum(f.custo_90d) as custo,
      sum(f.qtde_prox_aa) filter (where f.loja<>'Anastácio') as h,
      sum(f.qtde_90d) filter (where f.loja='Anastácio') as i,
      sum(f.venda_prox_aa) as vda_prox,
      sum(f.custo_prox_aa) as custo_prox,
      sum(f.qtde_prox_aa) as qtd_prox,
      sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_90,
      sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_base,
      max(f.data_fim) as fim
    from fonte f group by f.produto_cod,f.grupo_subgrupo
  ), por_subgrupo as (
    select f.grupo_subgrupo,
      sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde'))
      /nullif(sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')),0) as crescimento
    from fonte f group by f.grupo_subgrupo
  ), entradas as (
    select s.*,coalesce(c.custo_extra_unidade,0) as custo_extra,
      case when p.descricao ilike '%SO SAL%' and s.grupo_subgrupo like '1.%'
        and c.produto_cod is null then 1 else 0 end as sem_custo_proprio,
      greatest(0,least(4,coalesce(s.comp_90/nullif(s.comp_base,0),g.crescimento,1))) as m
    from por_sku s
    left join por_subgrupo g using (grupo_subgrupo)
    left join custo_proprio c on c.produto_cod=s.produto_cod
    left join painel.produtos p on p.produto_cod=s.produto_cod
  ), projecao as (
    select x.produto_cod,x.grupo_subgrupo,x.fim,x.sem_custo_proprio,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0)) as qty_prev,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0))*
        (case when x.d>0 then x.e/x.d else coalesce(x.vda_prox/nullif(x.qtd_prox,0),0) end) as vendas,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0))*
        (case when x.d>0 then (x.e-x.custo-x.d*x.custo_extra)/x.d
          else coalesce((x.vda_prox-x.custo_prox)/nullif(x.qtd_prox,0),0)-x.custo_extra end) as margem
    from entradas x
  ), abc as (
    select p.*,
      case when p.margem>0 and p.grupo_subgrupo<>'1.LINHA NUTRIÇÃO / MATERIA PRIMA'
        then sum(case when p.margem>0 and p.grupo_subgrupo<>'1.LINHA NUTRIÇÃO / MATERIA PRIMA'
          then p.margem else 0 end)
          over (order by p.margem desc range between unbounded preceding and current row)
        else null end as acum_margem,
      sum(case when p.margem>0 and p.grupo_subgrupo<>'1.LINHA NUTRIÇÃO / MATERIA PRIMA'
        then p.margem else 0 end) over () as total_margem
    from projecao p
  )
  select substring(a.grupo_subgrupo,1,1)::integer as linha,
    a.grupo_subgrupo::text,sum(a.vendas)::numeric as venda_projetada_90d,
    sum(a.vendas-a.margem)::numeric as cmv_projetado_90d,
    coalesce(sum(a.vendas) filter (where a.acum_margem/nullif(a.total_margem,0)<=0.8),0)::numeric as venda_curva_a_90d,
    count(*)::bigint as skus,max(a.fim)::date as data_fim,
    sum(a.sem_custo_proprio)::bigint as custos_producao_pendentes
  from abc a
  group by a.grupo_subgrupo
  order by 1,2), carteira as (WITH periods AS (
  SELECT (date_trunc('month',p_data_base)+interval '1 month')::date m1,
         (date_trunc('month',p_data_base)+interval '2 months')::date m2,
         (date_trunc('month',p_data_base)+interval '3 months')::date m3,
         (date_trunc('month',p_data_base)+interval '4 months')::date m4
 ),
 cat_code AS (
  SELECT btrim(produto_cod) k,
    CASE WHEN count(DISTINCT nullif(btrim(grupo_subgrupo),''))=1
      THEN min(nullif(btrim(grupo_subgrupo),'')) END grupo
  FROM painel.produtos GROUP BY 1
 ),
 cat_desc AS (
  SELECT lower(btrim(descricao)) k,
    CASE WHEN count(DISTINCT nullif(btrim(grupo_subgrupo),''))=1
      THEN min(nullif(btrim(grupo_subgrupo),'')) END grupo
  FROM painel.produtos GROUP BY 1
 ),
 orders AS (
  SELECT a.produto_codigo,a.descricao,a.data_pedido,a.calculado_em,
         greatest(0,coalesce(a.valor_total,0)) total,
         greatest(0,coalesce(a.valor_pendente,0)) pendente,
         coalesce(nullif(btrim(mc.grupo_subgrupo_manual),''),
           nullif(btrim(a.grupo_subgrupo),''),cc.grupo,cd.grupo,z.subgrupo,po.subgrupo,um.subgrupo) grupo
  FROM painel.alex_pedidos_em_aberto a
  LEFT JOIN public.compras_pedido_decisoes d
    ON d.loja=a.loja AND d.pedido=a.pedido AND d.produto_codigo=a.produto_codigo
  LEFT JOIN public.compras_pedido_classificacao mc
    ON mc.loja=a.loja AND mc.pedido=a.pedido AND mc.produto_codigo=a.produto_codigo
  LEFT JOIN cat_code cc ON cc.k=btrim(a.produto_codigo)
  LEFT JOIN cat_desc cd ON cd.k=lower(btrim(a.descricao))
  LEFT JOIN public.otb_cadastro_zacarini238_despesas z ON z.produto_codigo=btrim(a.produto_codigo)
  LEFT JOIN public.otb_cadastro_zacarini238_manual_por_sku um ON um.produto_codigo=btrim(a.produto_codigo)
  LEFT JOIN public.otb_zacarini238_manual_por_pedido po
    ON po.loja=a.loja AND po.pedido=a.pedido AND po.produto_codigo=btrim(a.produto_codigo)
    AND po.fornecedor_codigo=a.fornecedor_codigo
  WHERE lower(btrim(coalesce(nullif(d.decisao,''),a.decisao,'Aprovado')))
        NOT IN ('segurar','cancelar')
 ),
 sums AS (
  SELECT o.grupo,count(*) itens,round(sum(o.pendente),2) pendente,
    coalesce(round(sum(o.pendente) FILTER(WHERE o.data_pedido<p.m1),2),0) prior,
    coalesce(round(sum(o.total) FILTER(WHERE o.data_pedido>=p.m1 AND o.data_pedido<p.m2),2),0) r1,
    coalesce(round(sum(o.total) FILTER(WHERE o.data_pedido>=p.m2 AND o.data_pedido<p.m3),2),0) r2,
    coalesce(round(sum(o.total) FILTER(WHERE o.data_pedido>=p.m3 AND o.data_pedido<p.m4),2),0) r3
  FROM orders o CROSS JOIN periods p GROUP BY o.grupo
 )
select grupo,pendente from sums where grupo is not null), nomes as (select linha,grupo_subgrupo from pos where linha between 1 and 4 union select linha,grupo_subgrupo from abc where linha between 1 and 4),
 aliases as (select distinct grupo_subgrupo nome,upper(regexp_replace(trim(k),'[[:space:]]+',' ','g')) chave from nomes cross join lateral (values(grupo_subgrupo),(regexp_replace(grupo_subgrupo,'[ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿ]',' ','g'))) a(k)),
 candidatos as (select c.grupo,c.pendente,coalesce((select min(n.grupo_subgrupo) from nomes n where n.grupo_subgrupo=c.grupo),(select min(a.nome) from aliases a where a.chave in(upper(regexp_replace(trim(c.grupo),'[[:space:]]+',' ','g')),upper(regexp_replace(trim(regexp_replace(c.grupo,'[ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿ]',' ','g')),'[[:space:]]+',' ','g'))) having count(distinct a.nome)=1)) nome from carteira c),
 pendencias as (select distinct on(nome) nome,pendente from candidatos order by nome,grupo)
 select coalesce(jsonb_agg(jsonb_build_object('grupo',n.grupo_subgrupo,'linha',n.linha,'observado',case when coalesce(p.estoque_custo,0)>=0 and a.cmv_projetado_90d>0 then (coalesce(p.estoque_custo,0)+coalesce(c.pendente,0))*90/a.cmv_projetado_90d end,'sem_giro',coalesce(a.custos_producao_pendentes=0 and a.venda_projetada_90d=0 and a.cmv_projetado_90d=0,false))), '[]'::jsonb) into metas
 from nomes n left join pos p using(linha,grupo_subgrupo) left join abc a using(linha,grupo_subgrupo) left join pendencias c on c.nome=n.grupo_subgrupo;
 return dados||jsonb_build_object('metas_operacionais',metas);
end $fn$;
revoke all on function public.compras_reposicao_operacional(text,date) from public,anon;
grant execute on function public.compras_reposicao_operacional(text,date) to authenticated;
notify pgrst,'reload schema';
create function public.compras_entregas_operacionais() returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $fn$
declare v jsonb; filiais text[]:=public.compras_minhas_filiais(); begin
 if cardinality(filiais)=0 then raise exception 'Comprador sem filial' using errcode='42501'; end if;
 with cat_code as (
 select btrim(produto_cod) k,case when count(distinct nullif(btrim(grupo_subgrupo),''))=1 then min(nullif(btrim(grupo_subgrupo),'')) end grupo from painel.produtos group by 1
),cat_desc as (
 select lower(btrim(descricao)) k,case when count(distinct nullif(btrim(grupo_subgrupo),''))=1 then min(nullif(btrim(grupo_subgrupo),'')) end grupo from painel.produtos group by 1
), carteira as materialized (
 select a.loja,a.pedido,a.produto_codigo,a.descricao,a.fornecedor_nome,a.fornecedor_codigo,a.data_pedido,a.quantidade,a.quantidade_recebida,a.quantidade_pendente,a.valor_total,a.valor_pendente,a.situacao_recebimento,a.filial_nf,a.condicao_pagamento,
 coalesce(nullif(btrim(mc.grupo_subgrupo_manual),''),nullif(btrim(a.grupo_subgrupo),''),cc.grupo,cd.grupo,z.subgrupo,po.subgrupo,um.subgrupo) grupo,
 f.previsao_entrega,f.proximo_contato,f.retorno_fornecedor,f.posicionamento_comprador,f.transportadora,f.codigo_rastreio,f.status_entrega,f.atualizado_em
 from painel.alex_pedidos_em_aberto a
 left join public.compras_pedido_decisoes d using(loja,pedido,produto_codigo)
 left join public.compras_pedido_followups f using(loja,pedido,produto_codigo)
 left join public.compras_pedido_classificacao mc using(loja,pedido,produto_codigo)
 left join cat_code cc on cc.k=btrim(a.produto_codigo)
 left join cat_desc cd on cd.k=lower(btrim(a.descricao))
 left join public.otb_cadastro_zacarini238_despesas z on z.produto_codigo=btrim(a.produto_codigo)
 left join public.otb_cadastro_zacarini238_manual_por_sku um on um.produto_codigo=btrim(a.produto_codigo)
 left join public.otb_zacarini238_manual_por_pedido po on po.loja=a.loja and po.pedido=a.pedido and po.produto_codigo=btrim(a.produto_codigo) and po.fornecedor_codigo=a.fornecedor_codigo
 where a.filial_nf=any(filiais) and a.quantidade_pendente>0 and lower(btrim(coalesce(nullif(d.decisao,''),a.decisao,'Aprovado'))) not in ('segurar','cancelar')
), saldos as (
 select e.filial,e.produto_cod,case when count(*) filter(where qtde is null)>0 then null else sum(qtde) end estoque
 from painel.estoque e join (select distinct filial_nf,produto_codigo from carteira) k on k.filial_nf=e.filial and k.produto_codigo=e.produto_cod group by 1,2
), giros as (
 select a.loja,a.produto_cod,sum(a.qtde_90d) giro from painel.mv_abc_janelas a join (select distinct produto_codigo from carteira) k on k.produto_codigo=a.produto_cod
 where a.data_fim=(now() at time zone 'America/Campo_Grande')::date-1 group by 1,2
), dados as (
 select c.*,case when left(c.grupo,2) in ('1.','2.','3.','4.') then 'mercadoria' when left(c.grupo,2)='5.' then 'despesa' when left(c.grupo,2)='6.' then 'investimento' else 'sem_classificacao' end categoria,
 case when exists(select 1 from painel.estoque e where e.filial=c.filial_nf and (e.atualizado_em at time zone 'America/Campo_Grande')::date=(now() at time zone 'America/Campo_Grande')::date) then case when s.produto_cod is null then 0 else s.estoque end end estoque_local,
 g.giro giro90_local
 from carteira c left join saldos s on s.filial=c.filial_nf and s.produto_cod=c.produto_codigo left join giros g on g.produto_cod=c.produto_codigo and g.loja=case c.filial_nf when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande' when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim' when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end
)
select jsonb_build_object('base',(now() at time zone 'America/Campo_Grande')::date,'total',(select count(*) from dados where categoria='mercadoria'),'rows',case when (select count(*) from dados)<=2000 then coalesce((select jsonb_agg(to_jsonb(dados) order by data_pedido desc,loja,pedido,produto_codigo) from dados where categoria='mercadoria'),'[]'::jsonb) else null end) into v;
 return v;
end 
$fn$;
create function public.compras_pedidos_operacionais() returns table(id bigint,cotacao_id bigint,filial text,total numeric,fornecedor text,itens integer,estado text,pedido_siscom text,registrado_em timestamptz)
language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(i.id,q.id),q.id,q.filial,q.total,q.itens->0->>'fornecedor',jsonb_array_length(q.itens),case when l.pedido is not null then 'VINCULADO_SISCOM' else coalesce(r.estado,'RASCUNHO') end,l.pedido::text,q.criado_em
 from public.compras_cotacao_rascunhos q left join lateral(select p.id from painel.gestao_pedido_interno p where p.cotacao_id=q.id order by p.id desc limit 1)i on true left join lateral(select rv.estado from painel.gestao_pedido_revisoes rv where rv.cotacao_id=q.id order by rv.id desc limit 1)r on true left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=q.id
 where q.tipo_pedido='Mercadoria' and (q.filial=any(public.compras_minhas_filiais()) or (q.filial='REDE' and cardinality(public.compras_minhas_filiais())=6)) and (i.id is not null or r.estado is not null or q.criado_por=auth.uid()) order by q.criado_em desc limit 200;
$$;
revoke all on function public.compras_entregas_operacionais(), public.compras_pedidos_operacionais() from public,anon;
grant execute on function public.compras_entregas_operacionais(), public.compras_pedidos_operacionais() to authenticated;
notify pgrst,'reload schema';