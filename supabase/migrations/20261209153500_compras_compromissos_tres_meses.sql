-- Leitura gerencial: os mesmos meses da OTB, pelo valor do pedido, não pelo seu vencimento.
set local lock_timeout = '1s';

create function public.fn_compras_compromissos_tres_meses(p_inicio date)
returns jsonb
language plpgsql stable security definer
set search_path to ''
set statement_timeout to '7s'
as $$
declare
  v_uid uuid := auth.uid();
  v_acesso jsonb;
  v_result jsonb;
  v_hoje date := (now() at time zone 'America/Campo_Grande')::date;
begin
  if v_uid is null then
    raise exception 'Acesso gerencial obrigatório' using errcode='42501';
  end if;
  v_acesso := public.erp_acesso_estado();
  if (v_acesso->'master') is distinct from 'true'::jsonb
    or (
      (v_acesso->'admin_usuarios') is distinct from 'true'::jsonb
      and not exists (select 1 from auth.users u where u.id=v_uid
                      and u.raw_app_meta_data->>'compras_role'='gerencial')
    ) then
    raise exception 'Acesso gerencial obrigatório' using errcode='42501';
  end if;

  if p_inicio is null or p_inicio <> date_trunc('month',p_inicio)::date
     or p_inicio < v_hoje - interval '12 months' or p_inicio > v_hoje + interval '12 months' then
    raise exception 'Competência inválida' using errcode='22023';
  end if;

  with meses as (
    select (p_inicio + n * interval '1 month')::date as competencia
    from generate_series(0,2) g(n)
  ), fonte as (
    select max(s.ultima_atualizacao) as atualizada_em from painel.alex_pedidos_em_aberto_estado s
  ), siscom as (
    select date_trunc('month',a.data_pedido)::date as competencia, round(sum(a.valor_total),2) as valor,
           bool_and(a.valor_total is not null and a.valor_total>=0) as valido
    from painel.alex_pedidos_em_aberto a
    left join public.compras_pedido_decisoes d
      on (d.loja,d.pedido,d.produto_codigo)=(a.loja,a.pedido,a.produto_codigo)
    where a.data_pedido >= p_inicio and a.data_pedido < p_inicio + interval '3 months'
      and lower(btrim(coalesce(nullif(d.decisao,''),a.decisao,'Aprovado'))) not in ('segurar','cancelar')
    group by 1
  ), web as (
    -- O contrato existente considera só a revisão vigente e exclui pedidos vinculados ao SISCOM.
    select w.competencia, round(sum(w.valor),2) as valor,
           bool_and(w.valor is not null and w.valor>=0) as valido
    from public.fn_gestao_pedido_interno_compromissos(p_inicio,(p_inicio + interval '2 months')::date) w
    group by w.competencia
  )
  select jsonb_build_object('siscom_atualizado_em',f.atualizada_em,'rows',
    jsonb_agg(jsonb_build_object('competencia',m.competencia,
      'siscom',case when f.atualizada_em is null or s.valido is false then null else coalesce(s.valor,0) end,
      'web',case when w.valido is false then null else coalesce(w.valor,0) end)
      order by m.competencia))
  into v_result
  from meses m cross join fonte f
  left join siscom s using(competencia)
  left join web w using(competencia)
  group by f.atualizada_em;

  return v_result;
end $$;

revoke all on function public.fn_compras_compromissos_tres_meses(date) from public,anon,authenticated;
grant execute on function public.fn_compras_compromissos_tres_meses(date) to authenticated;
