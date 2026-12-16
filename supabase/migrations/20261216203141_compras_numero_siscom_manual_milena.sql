begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.compras_siscom_digitacao_registrar(bigint,boolean,bigint)'))) is distinct from '02d9aa8b3c9819a03612fd3ecc251a54' then raise exception 'Definição mudou: public.compras_siscom_digitacao_registrar(bigint,boolean,bigint)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_pedidos_web_historico(text,text,text,bigint,integer,text)'))) is distinct from '13716364e60896197ddf538adb228b06' then raise exception 'Definição mudou: public.compras_pedidos_web_historico(text,text,text,bigint,integer,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('painel.compras_siscom_conferente_ativo()'))) is distinct from '0c1570046b12f0f4ce0132918ff06316' then raise exception 'Definição mudou: painel.compras_siscom_conferente_ativo()'; end if;
end $guard$;
alter table painel.compras_siscom_digitacao_eventos
 add column numero_siscom_informado text
 check (numero_siscom_informado is null or (digitado is true and numero_siscom_informado ~ '^[0-9]{1,18}$' and numero_siscom_informado ~ '[1-9]'));

CREATE OR REPLACE FUNCTION public.compras_siscom_digitacao_registrar(p_id bigint, p_digitado boolean, p_esperado bigint, p_numero text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
declare uid uuid:=auth.uid(); v_estado text; v_id bigint; v_digitado boolean; v_novo bigint; v_filial text; v_anterior text; v_numero text:=btrim(p_numero);
begin
 if painel.compras_siscom_conferente_ativo() is not true then
  raise exception 'Marcação de digitação restrita à conta autorizada' using errcode='42501';
 end if;
 if p_id is null or p_id<1 or p_digitado is not true or v_numero is null or v_numero !~ '^[0-9]{1,18}$' or v_numero !~ '[1-9]' then raise exception 'Marcação inválida' using errcode='22023'; end if;
 select q.filial into v_filial from public.compras_cotacao_rascunhos q where q.id=p_id and q.tipo_pedido='Mercadoria' for update;
 if not found or v_filial is null or v_filial='REDE' then raise exception 'Pedido inválido' using errcode='22023'; end if;
 select x.estado into v_estado from painel.gestao_pedido_revisoes x where x.cotacao_id=p_id order by x.id desc limit 1;
 if v_estado is distinct from 'AUTORIZADO_SISCOM' or exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=p_id) then
  raise exception 'Pedido não autorizado ou já vinculado ao SISCOM' using errcode='40001';
 end if;
 select e.id,e.digitado,e.numero_siscom_informado into v_id,v_digitado,v_anterior from painel.compras_siscom_digitacao_eventos e where e.cotacao_id=p_id order by e.id desc limit 1;
 if v_id is distinct from p_esperado then raise exception 'Marcação mudou' using errcode='40001'; end if;
 if v_id is not null and v_digitado is true and v_anterior=v_numero then return v_id; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_filial||':'||ltrim(v_numero,'0'),734522));
 if exists(
   select 1 from public.compras_cotacao_rascunhos q
   join lateral (select e.numero_siscom_informado from painel.compras_siscom_digitacao_eventos e where e.cotacao_id=q.id order by e.id desc limit 1) e on true
   where q.filial=v_filial and q.id<>p_id and ltrim(e.numero_siscom_informado,'0')=ltrim(v_numero,'0')
 ) or exists(
   select 1 from painel.gestao_cotacao_pedido_siscom l
   join public.compras_cotacao_rascunhos q on q.id=l.cotacao_id
   where q.filial=v_filial and q.id<>p_id and ltrim(btrim(l.pedido),'0')=ltrim(v_numero,'0')
 ) then
   raise exception 'Número do SISCOM já informado nesta filial' using errcode='23505';
 end if;
 insert into painel.compras_siscom_digitacao_eventos(cotacao_id,digitado,registrado_por,numero_siscom_informado) values(p_id,true,uid,v_numero)
 returning id into v_novo;
 return v_novo;
end;
$function$;

revoke all on function public.compras_siscom_digitacao_registrar(bigint,boolean,bigint,text) from public,anon;
grant execute on function public.compras_siscom_digitacao_registrar(bigint,boolean,bigint,text) to authenticated;

CREATE OR REPLACE FUNCTION public.compras_pedidos_web_historico(p_filial text, p_estado text, p_busca text, p_antes bigint, p_linha integer, p_comprador text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET statement_timeout TO '5s'
AS $function$
declare uid uuid:=auth.uid(); v_busca text:=lower(nullif(btrim(p_busca),'')); v_rows jsonb; v_proximo bigint; v_comprador text:=lower(nullif(btrim(p_comprador),''));
begin
 if painel.compras_historico_acesso() is not true then raise exception 'Acesso restrito a Compras' using errcode='42501'; end if;
 if length(v_busca)>100 or length(v_comprador)>120 or (p_linha is not null and p_linha not between 1 and 4) or (p_antes is not null and p_antes<1) then raise exception 'Parâmetros inválidos' using errcode='22023'; end if;
 with pag as materialized (
  select q.id,q.filial,q.criado_em as registrado_em,n.numero,l.pedido::text as pedido_siscom,q.total,jsonb_array_length(q.itens) as itens,
    nullif(q.itens#>>'{0,comprador}','') as comprador,nullif(q.itens#>>'{0,fornecedor}','') as fornecedor,
    case when l.cotacao_id is not null then 'VINCULADO_SISCOM' else rv.estado end estado,
    d.digitado,d.numero_siscom_informado,d.id as versao_digitacao,coalesce(q.criado_por=uid,false) as meu
  from public.compras_cotacao_rascunhos q
  left join lateral (select r.id,r.estado from painel.gestao_pedido_revisoes r where r.cotacao_id=q.id order by r.id desc limit 1) rv on true
  left join painel.compras_pedido_numeros n on n.cotacao_id=q.id
  left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=q.id
  left join lateral (select e.id,e.digitado,e.numero_siscom_informado from painel.compras_siscom_digitacao_eventos e where e.cotacao_id=q.id order by e.id desc limit 1) d on true
  where q.tipo_pedido='Mercadoria' and (rv.id is not null or l.cotacao_id is not null)
    and not (q.id in (15,20,21,22) and rv.estado='CANCELADO')
    and (p_filial is null or q.filial=p_filial)
    and (p_estado is null or (case when l.cotacao_id is not null then 'VINCULADO_SISCOM' else rv.estado end)=p_estado)
    and (p_antes is null or q.id<p_antes)
    and (v_comprador is null or lower(btrim(q.itens#>>'{0,comprador}'))=v_comprador)
    and (p_linha is null or exists(
      select 1 from jsonb_array_elements(q.itens) i
      join painel.produtos p on p.produto_cod=i->>'produto_codigo'
      where p.linha=p_linha
    ))
    and (v_busca is null or strpos(lower(concat_ws(' ',n.numero::text,l.pedido::text,d.numero_siscom_informado,q.itens#>>'{0,comprador}',q.itens#>>'{0,fornecedor}')),v_busca)>0)
  order by q.id desc limit 31
 ), visible as (select * from pag order by id desc limit 30)
 select coalesce(jsonb_agg(to_jsonb(visible) order by id desc),'[]'::jsonb),case when (select count(*) from pag)>30 then min(id) end
 into v_rows,v_proximo from visible;
 return jsonb_build_object('pedidos',v_rows,'proximo',v_proximo,'pode_marcar',painel.compras_siscom_conferente_ativo(),
  'compradores',coalesce((
   select jsonb_agg(b.nome order by lower(b.nome),b.nome) from (
     select min(btrim(q.itens#>>'{0,comprador}')) as nome
     from public.compras_cotacao_rascunhos q
     where q.tipo_pedido='Mercadoria' and length(btrim(q.itens#>>'{0,comprador}')) between 1 and 120
       and (exists(select 1 from painel.gestao_pedido_revisoes rv where rv.cotacao_id=q.id)
            or exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=q.id))
       and not (q.id in (15,20,21,22) and (select rv.estado from painel.gestao_pedido_revisoes rv where rv.cotacao_id=q.id order by rv.id desc limit 1)='CANCELADO')
     group by lower(btrim(q.itens#>>'{0,comprador}'))
   ) b
  ),'[]'::jsonb),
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
$function$;

notify pgrst, 'reload schema';
commit;
