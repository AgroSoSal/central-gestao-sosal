create or replace function public.fn_compras_followup_carteira()
returns jsonb language plpgsql stable security definer set search_path to '' set statement_timeout to '10s' as $$
declare v jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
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
 where a.quantidade_pendente>0 and lower(btrim(coalesce(nullif(d.decisao,''),a.decisao,'Aprovado'))) not in ('segurar','cancelar')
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
select jsonb_build_object('base',(now() at time zone 'America/Campo_Grande')::date,'total',(select count(*) from dados),'rows',case when (select count(*) from dados)<=2000 then coalesce((select jsonb_agg(to_jsonb(dados) order by data_pedido desc,loja,pedido,produto_codigo) from dados),'[]'::jsonb) else null end) into v;
 return v;
end $$;
revoke all on function public.fn_compras_followup_carteira() from public,anon,authenticated;
grant execute on function public.fn_compras_followup_carteira() to authenticated;

-- Atualiza somente a data, preservando todos os demais campos e auditoria existente.
create or replace function public.fn_compras_followup_previsao_lote(p_loja text,p_pedido text,p_itens jsonb,p_previsao date)
returns integer language plpgsql security definer set search_path to '' set statement_timeout to '15s' as $$
declare r record; f public.compras_pedido_followups%rowtype; n integer:=0;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_loja is null or p_pedido is null or length(p_loja)>100 or length(p_pedido)>100 or p_previsao is null or p_itens is null or jsonb_typeof(p_itens)<>'array' then raise exception 'Dados inválidos' using errcode='22023'; end if;
 if jsonb_array_length(p_itens) not between 1 and 200 or exists(select 1 from jsonb_to_recordset(p_itens) x(codigo text,versao timestamptz) where codigo is null or length(codigo) not between 1 and 150) or (select count(distinct codigo) from jsonb_to_recordset(p_itens) x(codigo text,versao timestamptz))<>jsonb_array_length(p_itens) then raise exception 'Seleção inválida' using errcode='22023'; end if;
 for r in select * from jsonb_to_recordset(p_itens) x(codigo text,versao timestamptz) order by codigo loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(jsonb_build_array(p_loja,p_pedido,r.codigo)::text,0));
  select * into f from public.compras_pedido_followups t where (t.loja,t.pedido,t.produto_codigo)=(p_loja,p_pedido,r.codigo);
  if f.atualizado_em is distinct from r.versao then raise exception 'Acompanhamento alterado; atualize a consulta' using errcode='40001'; end if;
  perform public.fn_salvar_followup_compra(p_loja,p_pedido,r.codigo,p_previsao,f.proximo_contato,f.retorno_fornecedor,f.posicionamento_comprador,f.transportadora,f.codigo_rastreio,coalesce(f.status_entrega,'Aguardando fornecedor'));
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.fn_compras_followup_previsao_lote(text,text,jsonb,date) from public,anon,authenticated;
grant execute on function public.fn_compras_followup_previsao_lote(text,text,jsonb,date) to authenticated;