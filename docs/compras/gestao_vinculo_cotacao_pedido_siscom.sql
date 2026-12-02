-- Vínculo documental com pedido EXISTENTE na extração integral do SISCOM.
-- Não emite, cancela, aprova ou compromete verba. REDE exige rateio específico.
create table painel.gestao_cotacao_pedido_siscom (
 cotacao_id bigint primary key references public.compras_cotacao_rascunhos(id),
 loja text not null,
 pedido text not null,
 importacao_id bigint not null,
 data_pedido date not null,
 fornecedor text not null,
 valor_calculado numeric not null,
 registrado_por uuid not null,
 registrado_em timestamptz not null default now(),
 unique(loja,pedido)
);
alter table painel.gestao_cotacao_pedido_siscom enable row level security;
revoke all on painel.gestao_cotacao_pedido_siscom from public,anon,authenticated;
create function public.fn_gestao_cotacao_vinculo_siscom(p_id bigint)
returns table(loja text,pedido text,data_pedido date,fornecedor text,valor_calculado numeric,registrado_em timestamptz)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 return query select a.loja,a.pedido,a.data_pedido,a.fornecedor,a.valor_calculado,a.registrado_em from painel.gestao_cotacao_pedido_siscom a where a.cotacao_id=p_id;
end $$;
revoke all on function public.fn_gestao_cotacao_vinculo_siscom(bigint) from public,anon,authenticated;
grant execute on function public.fn_gestao_cotacao_vinculo_siscom(bigint) to authenticated;
create function public.fn_gestao_cotacao_vincular_siscom(p_id bigint,p_pedido text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='8s' set lock_timeout='2s' as $$
declare q public.compras_cotacao_rascunhos%rowtype; v_loja text; v_fornecedor text; v_import bigint; v_data date; v_total numeric; v_count bigint; v_ok boolean; v_estado text;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_pedido is null or length(trim(p_pedido)) not between 1 and 100 then raise exception 'Número inválido' using errcode='22023'; end if;
 select * into q from public.compras_cotacao_rascunhos r where r.id=p_id and coalesce(r.tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação inexistente' using errcode='22023'; end if;
 select r.estado into v_estado from painel.gestao_pedido_revisoes r where r.cotacao_id=p_id order by r.id desc limit 1;
 if v_estado is distinct from 'AGUARDANDO_VERBA' then raise exception 'Revisão comercial obrigatória' using errcode='22023'; end if;
 v_loja:=case q.filial when 'BDS' then 'SO SAL' when 'CG' then 'CAMPO GRANDE' when 'RIO' then 'RIO VERDE' when 'CX' then 'COXIM' when 'PG' then 'PEDRO GOMES' when 'AN' then 'ANASTACIO' end;
 if v_loja is null then raise exception 'Vínculo somente para filial individual' using errcode='22023'; end if;
 select min(trim(i->>'fornecedor')) into v_fornecedor from jsonb_array_elements(q.itens) i;
 if v_fornecedor is null or (select count(distinct lower(trim(i->>'fornecedor'))) from jsonb_array_elements(q.itens) i)<>1 then raise exception 'Fornecedor inválido' using errcode='22023'; end if;
 select count(*),min(r.importacao_id),min(r.data_pedido),sum(round(r.valor_total_calculado,2)),bool_and(r.data_pedido is not null and r.data_pedido>=(q.criado_em at time zone 'America/Campo_Grande')::date and r.fornecedor_nome is not null and lower(trim(r.fornecedor_nome))=lower(v_fornecedor) and r.produto_codigo is not null and r.quantidade>0 and r.valor_total_calculado is not null)
 into v_count,v_import,v_data,v_total,v_ok from painel.v_alex_rpa_pedidos_ultimo_arquivo r where r.loja_origem=v_loja and r.pedido=trim(p_pedido);
 if v_count=0 or v_ok is distinct from true or v_total is distinct from q.total then raise exception 'Pedido ausente ou divergente: fornecedor, data ou total' using errcode='22023'; end if;
 if exists(with esperado as (
 select i->>'produto_codigo' codigo,sum((i->>'quantidade')::numeric) quantidade,sum(round((i->>'quantidade')::numeric*(i->>'custo_unitario')::numeric*(1-(i->>'desconto_percentual')::numeric/100),2)) valor from jsonb_array_elements(q.itens) i group by 1
 ), real as (
 select r.produto_codigo codigo,sum(r.quantidade) quantidade,sum(round(r.valor_total_calculado,2)) valor from painel.v_alex_rpa_pedidos_ultimo_arquivo r where r.loja_origem=v_loja and r.pedido=trim(p_pedido) group by 1
 ) select 1 from esperado e full join real r using(codigo) where e.quantidade is distinct from r.quantidade or e.valor is distinct from r.valor) then raise exception 'Itens, quantidades ou valores divergentes' using errcode='22023'; end if;
 insert into painel.gestao_cotacao_pedido_siscom(cotacao_id,loja,pedido,importacao_id,data_pedido,fornecedor,valor_calculado,registrado_por)
 values(p_id,v_loja,trim(p_pedido),v_import,v_data,v_fornecedor,v_total,(select auth.uid()));
 return p_id;
end $$;
revoke all on function public.fn_gestao_cotacao_vincular_siscom(bigint,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_cotacao_vincular_siscom(bigint,text) to authenticated;