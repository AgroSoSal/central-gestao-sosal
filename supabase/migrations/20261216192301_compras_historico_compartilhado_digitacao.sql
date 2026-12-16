begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.compras_pedido_web_ficha(bigint)'))) is distinct from 'a9ca94ff7b4dc77d7061f4f7ca78bbf3'
 then raise exception 'Base da ficha de pedido mudou'; end if;
end $guard$;

create function painel.compras_historico_acesso()
returns boolean language sql stable set search_path to 'pg_catalog' as $access$
 select exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))
 and (erp.master_ativo() is true or cardinality(public.compras_minhas_filiais())>0);
$access$;
revoke all on function painel.compras_historico_acesso() from public,anon,authenticated;

create function painel.compras_siscom_conferente_ativo()
returns boolean language sql stable set search_path to 'pg_catalog' as $mark$
 select cardinality(public.compras_minhas_filiais())>0 and exists(
   select 1 from auth.users u join erp.cadastros_autorizados c on c.usuario_id=u.id and c.email=lower(u.email)
   where u.id=auth.uid() and lower(u.email)='adm.operacoes@agrososal.com.br'
     and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
     and c.area='compras' and c.status='ativado'
 );
$mark$;
revoke all on function painel.compras_siscom_conferente_ativo() from public,anon,authenticated;

create table painel.compras_siscom_digitacao_eventos(
 id bigint generated always as identity primary key,
 cotacao_id bigint not null references public.compras_cotacao_rascunhos(id),
 digitado boolean not null,
 registrado_por uuid not null,
 registrado_em timestamptz not null default clock_timestamp()
);
alter table painel.compras_siscom_digitacao_eventos enable row level security;
revoke all on painel.compras_siscom_digitacao_eventos from public,anon,authenticated;
create index compras_siscom_digitacao_pedido on painel.compras_siscom_digitacao_eventos(cotacao_id,id desc);

create function public.compras_siscom_digitacao_registrar(p_id bigint,p_digitado boolean,p_esperado bigint)
returns bigint language plpgsql security definer set search_path to 'pg_catalog' set statement_timeout to '5s' set lock_timeout to '2s' as $register$
declare uid uuid:=auth.uid(); v_estado text; v_id bigint; v_digitado boolean; v_novo bigint;
begin
 if painel.compras_siscom_conferente_ativo() is not true then
  raise exception 'Marcação de digitação restrita à conta autorizada' using errcode='42501';
 end if;
 if p_id is null or p_id<1 or p_digitado is null then raise exception 'Marcação inválida' using errcode='22023'; end if;
 perform 1 from public.compras_cotacao_rascunhos q where q.id=p_id and q.tipo_pedido='Mercadoria' for update;
 if not found then raise exception 'Pedido inválido' using errcode='22023'; end if;
 select x.estado into v_estado from painel.gestao_pedido_revisoes x where x.cotacao_id=p_id order by x.id desc limit 1;
 if v_estado is distinct from 'AUTORIZADO_SISCOM' or exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=p_id) then
  raise exception 'Pedido não autorizado ou já vinculado ao SISCOM' using errcode='40001';
 end if;
 select e.id,e.digitado into v_id,v_digitado from painel.compras_siscom_digitacao_eventos e where e.cotacao_id=p_id order by e.id desc limit 1;
 if v_id is distinct from p_esperado then raise exception 'Marcação mudou' using errcode='40001'; end if;
 if v_id is not null and v_digitado=p_digitado then return v_id; end if;
 insert into painel.compras_siscom_digitacao_eventos(cotacao_id,digitado,registrado_por) values(p_id,p_digitado,uid)
 returning id into v_novo;
 return v_novo;
end;
$register$;
revoke all on function public.compras_siscom_digitacao_registrar(bigint,boolean,bigint) from public,anon;
grant execute on function public.compras_siscom_digitacao_registrar(bigint,boolean,bigint) to authenticated;

create function public.compras_pedidos_web_historico(p_filial text,p_estado text,p_busca text,p_antes bigint)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog' set statement_timeout to '5s' as $history$
declare uid uuid:=auth.uid(); v_busca text:=lower(nullif(btrim(p_busca),'')); v_rows jsonb; v_proximo bigint;
begin
 if painel.compras_historico_acesso() is not true then raise exception 'Acesso restrito a Compras' using errcode='42501'; end if;
 if length(v_busca)>100 or (p_antes is not null and p_antes<1) then raise exception 'Parâmetros inválidos' using errcode='22023'; end if;
 with pag as materialized (
  select q.id,q.filial,q.criado_em as registrado_em,n.numero,l.pedido::text as pedido_siscom,q.total,jsonb_array_length(q.itens) as itens,
    nullif(q.itens#>>'{0,comprador}','') as comprador,nullif(q.itens#>>'{0,fornecedor}','') as fornecedor,
    case when l.cotacao_id is not null then 'VINCULADO_SISCOM' else rv.estado end estado,
    d.digitado,d.id as versao_digitacao,coalesce(q.criado_por=uid,false) as meu
  from public.compras_cotacao_rascunhos q
  left join lateral (select r.id,r.estado from painel.gestao_pedido_revisoes r where r.cotacao_id=q.id order by r.id desc limit 1) rv on true
  left join painel.compras_pedido_numeros n on n.cotacao_id=q.id
  left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=q.id
  left join lateral (select e.id,e.digitado from painel.compras_siscom_digitacao_eventos e where e.cotacao_id=q.id order by e.id desc limit 1) d on true
  where q.tipo_pedido='Mercadoria' and (rv.id is not null or l.cotacao_id is not null)
    and not (q.id in (15,20,21,22) and rv.estado='CANCELADO')
    and (p_filial is null or q.filial=p_filial)
    and (p_estado is null or (case when l.cotacao_id is not null then 'VINCULADO_SISCOM' else rv.estado end)=p_estado)
    and (p_antes is null or q.id<p_antes)
    and (v_busca is null or strpos(lower(concat_ws(' ',n.numero::text,l.pedido::text,q.itens#>>'{0,comprador}',q.itens#>>'{0,fornecedor}')),v_busca)>0)
  order by q.id desc limit 31
 ), visible as (select * from pag order by id desc limit 30)
 select coalesce(jsonb_agg(to_jsonb(visible) order by id desc),'[]'::jsonb),case when (select count(*) from pag)>30 then min(id) end
 into v_rows,v_proximo from visible;
 return jsonb_build_object('pedidos',v_rows,'proximo',v_proximo,'pode_marcar',painel.compras_siscom_conferente_ativo(),
  'rascunhos',case when erp.master_ativo() is not true then coalesce((
   select jsonb_agg(to_jsonb(d) order by d.cotacao_id desc) from (
    select q.id cotacao_id,q.filial,q.itens#>>'{0,fornecedor}' fornecedor
    from public.compras_cotacao_rascunhos q
    where q.criado_por=uid and q.tipo_pedido='Mercadoria'
    and (q.filial=any(public.compras_minhas_filiais()) or (q.filial='REDE' and cardinality(public.compras_minhas_filiais())=6))
    and not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=q.id)
    and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=q.id)
    order by q.id desc limit 30
   ) d),'[]'::jsonb) else '[]'::jsonb end,
  'comprador',erp.master_ativo() is not true and cardinality(public.compras_minhas_filiais())>0);
end;
$history$;
revoke all on function public.compras_pedidos_web_historico(text,text,text,bigint) from public,anon;
grant execute on function public.compras_pedidos_web_historico(text,text,text,bigint) to authenticated;

CREATE OR REPLACE FUNCTION public.compras_pedido_web_ficha(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET statement_timeout TO '6s'
AS $function$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null or p_id is null or p_id<=0 or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then
  raise exception 'Pedido não disponível' using errcode='42501';
 end if;
 if painel.compras_historico_acesso() is not true then
  raise exception 'Pedido não disponível' using errcode='42501';
 end if;
 select jsonb_build_object(
   'protocolo',q.id,'numero',n.numero,'numero_siscom',l.pedido,'filial',q.filial,'registrado_em',q.criado_em,
   'png_liberado',coalesce((erp.master_ativo() or q.filial=any(public.compras_minhas_filiais()) or (q.filial='REDE' and cardinality(public.compras_minhas_filiais())=6)) and n.numero>0 and r.estado in ('AUTORIZADO_SISCOM','VINCULADO_SISCOM') and (
     select lower(u.email)='alexzacarini@agrososal.com.br'
     from painel.gestao_pedido_revisoes aprova join auth.users u on u.id=aprova.registrado_por
     where aprova.cotacao_id=q.id and aprova.estado='AUTORIZADO_SISCOM' order by aprova.id desc limit 1
   ),false),
   'estado',case when l.pedido is not null then 'VINCULADO_SISCOM' else coalesce(r.estado,'RASCUNHO') end,
   'fornecedor',first.i->>'fornecedor','codigo_fornecedor',head.h->>'fornecedor_codigo','cnpj',s.cnpj,'cidade',s.cidade,'uf',s.uf,
   'comprador',first.i->>'comprador','pagamento',first.i->>'condicao_pagamento','frete',first.i->>'frete',
   'entrega',first.i->>'chegada_prevista','transportadora',head.h->>'transportadora','endereco',head.h->>'endereco_entrega',
   'revisao_editavel',case when q.criado_por=auth.uid() and r.estado='EM_REVISAO' and (q.filial=any(public.compras_minhas_filiais()) or (q.filial='REDE' and cardinality(public.compras_minhas_filiais())=6)) and l.cotacao_id is null then r.id end,
   'finalidade',head.h->>'finalidade','centro_custo',head.h->>'centro_custo','venda_casada',head.h->'venda_casada','observacoes',q.observacao,'fiscal',head.h->>'informacoes_fiscais',
   'custos_informados',coalesce(head.h->'custos_informados_centavos','{}'::jsonb),'total',q.total,
   'itens',coalesce((select jsonb_agg(jsonb_build_object(
    'codigo',e.i->>'produto_codigo','descricao',e.i->>'descricao','marca',e.i->>'marca','quantidade',e.i->'quantidade',
    'unidade_medida',e.i->>'unidade_medida','preco',e.i->'custo_unitario','desconto',e.i->'desconto_percentual','rateio',e.i->'rateio_filiais'
   ) order by e.pos) from jsonb_array_elements(q.itens) with ordinality e(i,pos)),'[]'::jsonb))
 into result from public.compras_cotacao_rascunhos q
 cross join lateral (select q.itens->0 as i) first
 cross join lateral (select first.i->'cabecalho_web' as h) head
 left join painel.compras_pedido_numeros n on n.cotacao_id=q.id
 left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=q.id
 left join lateral (select rv.id,rv.estado from painel.gestao_pedido_revisoes rv where rv.cotacao_id=q.id order by rv.id desc limit 1) r on true
 left join painel.compras_fornecedores_siscom s on s.codigo=head.h->>'fornecedor_codigo' and upper(btrim(s.nome))=upper(btrim(first.i->>'fornecedor'))
 where q.id=p_id and q.tipo_pedido='Mercadoria'
   and not (q.id in (15,20,21,22) and r.estado='CANCELADO')
   and (r.id is not null or l.cotacao_id is not null or erp.master_ativo() or q.criado_por=uid);
 if result is null then raise exception 'Pedido não disponível' using errcode='42501'; end if;
 return result;
end $function$;
commit;
