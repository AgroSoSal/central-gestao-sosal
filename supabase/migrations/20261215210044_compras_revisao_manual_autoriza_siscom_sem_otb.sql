set local lock_timeout='2s';
set local statement_timeout='12s';

alter table painel.gestao_pedido_revisoes
 drop constraint gestao_pedido_revisoes_estado_check,
 add constraint gestao_pedido_revisoes_estado_check
 check(estado in ('EM_REVISAO','DEVOLVIDO','CANCELADO','AGUARDANDO_VERBA','REPROVADO','AUTORIZADO_SISCOM'));

create function public.fn_gestao_pedido_decisao_manual_comercial(p_id bigint,p_esperado bigint,p_acao text,p_motivo text)
 returns bigint language plpgsql security definer
 set search_path to '' set statement_timeout to '5s' set lock_timeout to '2s'
as $body$
declare u uuid:=(select auth.uid()); r_id bigint; r_estado text; novo bigint; v_novo text; q public.compras_cotacao_rascunhos%rowtype;
begin
 if u is null or not exists(select 1 from public.profiles p where p.id=u and p.role='master' and p.ativo) then
  raise exception 'Master ativo obrigatório' using errcode='42501';
 end if;
 if p_id is null or p_id<1 or p_esperado is null or p_esperado<1 or p_acao is null or p_acao not in ('APROVAR','REPROVAR')
  or p_motivo is null or length(btrim(p_motivo)) not between 5 and 500 then
  raise exception 'Parâmetros inválidos' using errcode='22023';
 end if;
 -- Serialize with the existing review and internal-order paths.
 select c.* into q from public.compras_cotacao_rascunhos c where c.id=p_id and coalesce(c.tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Pedido não encontrado' using errcode='22023'; end if;
 select r.id,r.estado into r_id,r_estado from painel.gestao_pedido_revisoes r where r.cotacao_id=p_id order by r.id desc limit 1;
 if r_id is distinct from p_esperado then raise exception 'Revisão desatualizada' using errcode='40001'; end if;
 if r_estado is distinct from 'EM_REVISAO'
  or exists(select 1 from painel.gestao_cotacao_pedido_siscom s where s.cotacao_id=p_id)
  or exists(select 1 from painel.gestao_pedido_reserva_financeira f where f.cotacao_id=p_id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=f.id))
  or exists(select 1 from painel.gestao_pedido_interno i join painel.gestao_pedido_liberacao_manual m on m.pedido_interno_id=i.id where i.cotacao_id=p_id)
 then raise exception 'Pedido fora da fila de decisão' using errcode='22023'; end if;
 v_novo:=case when p_acao='APROVAR' then 'AUTORIZADO_SISCOM' else 'REPROVADO' end;
 if p_acao='APROVAR' then
  if q.filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') or q.total is null or q.total<=0 or
     jsonb_typeof(q.itens) is distinct from 'array' then
   raise exception 'Conferir filial, itens e total do pedido' using errcode='22023';
  end if;
  if jsonb_array_length(q.itens) not between 1 and 40 or exists(
    select 1 from jsonb_array_elements(q.itens) i where
     nullif(btrim(i->>'produto_codigo'),'') is null or
     nullif(btrim(i->>'fornecedor'),'') is null or lower(btrim(i->>'fornecedor'))='fornecedor a confirmar' or
     nullif(btrim(i->>'condicao_pagamento'),'') is null or nullif(btrim(i->>'chegada_prevista'),'') is null or
     nullif(btrim(i->>'comprador'),'') is null or coalesce(lower(btrim(i->>'frete')),'') not in ('cif','fob')
   ) or (select count(distinct lower(btrim(i->>'fornecedor'))) from jsonb_array_elements(q.itens) i)<>1 then
   raise exception 'Conferir fornecedor único, comprador, frete, chegada e pagamento' using errcode='22023';
  end if;
  if q.filial='REDE' and exists(select 1 from jsonb_array_elements(q.itens) i
   where case
    when jsonb_typeof(i->'rateio_filiais') is distinct from 'array' then true
    when jsonb_array_length(i->'rateio_filiais')<>6 then true
    when exists(select 1 from jsonb_array_elements_text(i->'rateio_filiais') v(n) where v.n is null or v.n !~ '^[0-9]{1,12}$') then true
    when coalesce(i->>'quantidade','') !~ '^[0-9]{1,12}(\.[0-9]{1,4})?$' then true
    else (select sum(v.n::numeric) from jsonb_array_elements_text(i->'rateio_filiais') v(n)) is distinct from (i->>'quantidade')::numeric
   end) then raise exception 'Conferir rateio por filial antes de autorizar' using errcode='22023'; end if;
 end if;
 -- Single audited transition. No internal order or financial reservation is created.
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por)
 values(p_id,v_novo,btrim(p_motivo),u) returning id into novo;
 return novo;
end
$body$;

create function public.fn_gestao_fila_revisao_comercial(p_estado text,p_filial text,p_busca text)
 returns table(cotacao_id bigint,filial text,total numeric,fornecedor text,itens integer,estado text,registrado_em timestamptz)
 language plpgsql stable security definer set search_path to '' set statement_timeout to '5s'
as $body$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
  raise exception 'Master ativo obrigatório' using errcode='42501';
 end if;
 if (p_estado is not null and p_estado not in ('EM_REVISAO','AUTORIZADO_SISCOM','REPROVADO')) or
    (p_filial is not null and p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN')) or length(coalesce(p_busca,''))>80 then
  raise exception 'Filtros inválidos' using errcode='22023';
 end if;
 return query
 select q.id,q.filial,q.total,q.itens->0->>'fornecedor',jsonb_array_length(q.itens),r.estado,r.registrado_em
 from public.compras_cotacao_rascunhos q
 join lateral (select x.id,x.estado,x.registrado_em from painel.gestao_pedido_revisoes x where x.cotacao_id=q.id order by x.id desc limit 1) r on true
 where coalesce(q.tipo_pedido,'Mercadoria')='Mercadoria'
  and (p_estado is null or r.estado=p_estado) and (p_filial is null or q.filial=p_filial)
  and (nullif(btrim(p_busca),'') is null or strpos(q.id::text,btrim(p_busca))>0 or strpos(lower(coalesce(q.itens->0->>'fornecedor','')),lower(btrim(p_busca)))>0)
  and (r.estado<>'EM_REVISAO' or not exists(select 1 from painel.gestao_cotacao_pedido_siscom s where s.cotacao_id=q.id))
 order by r.id desc limit 200;
end
$body$;

create function public.fn_gestao_revisao_estoque_itens(p_id bigint)
 returns table(produto_codigo text,estoque numeric)
 language plpgsql stable security definer set search_path to '' set statement_timeout to '5s'
as $body$
declare v_filial text; v_itens jsonb; v_hoje date:=(now() at time zone 'America/Campo_Grande')::date; v_filiais text[];
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
  raise exception 'Master ativo obrigatório' using errcode='42501';
 end if;
 select q.filial,q.itens into v_filial,v_itens from public.compras_cotacao_rascunhos q where q.id=p_id and coalesce(q.tipo_pedido,'Mercadoria')='Mercadoria';
 if not found or v_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') then return; end if;
 v_filiais:=case when v_filial='REDE' then array['BDS','CG','RIO','CX','PG','AN'] else array[v_filial] end;
 return query
 with ids as (select distinct i->>'produto_codigo' as code from jsonb_array_elements(v_itens) i),
 cobertura as (select count(distinct e.filial)=cardinality(v_filiais) as completa from painel.estoque e
    where e.filial=any(v_filiais) and e.atualizado_em>=(v_hoje::timestamp at time zone 'America/Campo_Grande'))
 select ids.code,case when c.completa and count(e.produto_cod)>0 and bool_and(e.qtde is not null and
  coalesce(e.atualizado_em>=(v_hoje::timestamp at time zone 'America/Campo_Grande'),false)) then sum(e.qtde) end
 from ids cross join cobertura c
 left join painel.estoque e on e.produto_cod=ids.code and e.filial=any(v_filiais)
 where ids.code is not null
 group by ids.code,c.completa;
end
$body$;

revoke all on function public.fn_gestao_pedido_decisao_manual_comercial(bigint,bigint,text,text),public.fn_gestao_fila_revisao_comercial(text,text,text),public.fn_gestao_revisao_estoque_itens(bigint) from public,anon;
grant execute on function public.fn_gestao_pedido_decisao_manual_comercial(bigint,bigint,text,text),public.fn_gestao_fila_revisao_comercial(text,text,text),public.fn_gestao_revisao_estoque_itens(bigint) to authenticated;
notify pgrst,'reload schema';
