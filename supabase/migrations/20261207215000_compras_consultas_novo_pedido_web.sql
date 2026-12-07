create function public.fn_compras_fornecedores_pedidos_web(p_filial text)
returns table(codigo text,nome text) language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
  if not exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
    raise exception 'Acesso restrito' using errcode='42501';
  end if;
  if p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') then
    raise exception 'Filial inválida' using errcode='22023';
  end if;
  return query select distinct o.fornecedor_codigo::text, btrim(o.fornecedor_nome)
  from painel.alex_pedidos_em_aberto o
  where (p_filial='REDE' or o.filial_nf=p_filial) and o.fornecedor_codigo is not null and btrim(o.fornecedor_nome)<>''
  order by 2,1;
end $$;

create function public.fn_compras_historico_item_web(p_filial text,p_codigo text)
returns table(vendas_30d numeric,ultima_data date,ultimo_custo numeric) language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
declare hoje date := (now() at time zone 'America/Campo_Grande')::date;
begin
  if not exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
    raise exception 'Acesso restrito' using errcode='42501';
  end if;
  if p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') then
    raise exception 'Filial inválida' using errcode='22023';
  end if;
  if p_codigo is null or length(p_codigo) not between 1 and 150 then raise exception 'Código inválido' using errcode='22023'; end if;
  return query
  with vendas as (
    select sum(v.qtde)::numeric as qtde from painel.vendas v
    where v.produto_cod=p_codigo and (p_filial='REDE' or v.filial=p_filial)
      and v.visao='vendido' and not v.dev and v.data between hoje-29 and hoje
  ), ultima as (
    select c.data::date as dia, (sum(c.valor)/nullif(sum(c.qtde),0))::numeric as custo
    from painel.compras c where c.produto_cod=p_codigo and (p_filial='REDE' or c.filial=p_filial)
      and c.tipo='cpa' and not c.dev and c.operacao='COMPRA DE MERCADORIA' and c.data<=hoje
    group by c.data order by c.data desc limit 1
  )
  select vendas.qtde, ultima.dia, ultima.custo from vendas left join ultima on true;
end $$;
revoke all on function public.fn_compras_historico_item_web(text,text),public.fn_compras_fornecedores_pedidos_web(text) from public,anon;
grant execute on function public.fn_compras_historico_item_web(text,text),public.fn_compras_fornecedores_pedidos_web(text) to authenticated;