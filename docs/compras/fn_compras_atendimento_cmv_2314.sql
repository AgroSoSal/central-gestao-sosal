CREATE OR REPLACE FUNCTION public.fn_compras_atendimento_cmv_2314(p_data_base date, p_codigos text[])
 RETURNS TABLE(produto_codigo text, grupo_subgrupo text, cmv_previsto_90d numeric, data_fim date, custo_producao_pendente boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.profiles pr
    where pr.id = (select auth.uid()) and pr.role='master' and pr.ativo
  ) then
    raise exception 'Acesso restrito ao Master ativo' using errcode='42501';
  end if;
  if p_data_base is null or p_data_base < date '2022-01-01'
    or p_data_base > current_date+interval '30 days' then
    raise exception 'Data-base inválida' using errcode='22023';
  end if;

  if p_codigos is null or cardinality(p_codigos) not between 1 and 40 or exists(select 1 from unnest(p_codigos) c where c is null or length(c)>60) then raise exception 'Seleção inválida' using errcode='22023'; end if;
  return query
  with custo_proprio as (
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
  )
  select p.produto_cod::text,p.grupo_subgrupo::text,(p.vendas-p.margem)::numeric,p.fim::date,(p.sem_custo_proprio>0)
  from projecao p where p.produto_cod::text=any(p_codigos)
  order by p.produto_cod,p.grupo_subgrupo;
end;
$function$
;
revoke all on function public.fn_compras_atendimento_cmv_2314(date,text[]) from public,anon;
grant execute on function public.fn_compras_atendimento_cmv_2314(date,text[]) to authenticated;
