set local lock_timeout = '2s';
set local statement_timeout = '30s';
do $cass_base$ begin
 if md5(pg_get_functiondef(to_regprocedure('painel.compras_catalogo_fornecedores_rede(text)'))) is distinct from '9c5ce387129b9a2f20981a35ccc5fb48' then raise exception 'Base de compras mudou: painel.compras_catalogo_fornecedores_rede(text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_compras_fornecedores_pedidos_web(text)'))) is distinct from '94564595b784d97da6a5536b5cc8bb07' then raise exception 'Base de compras mudou: public.fn_compras_fornecedores_pedidos_web(text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_compras_salvar_cotacao_rascunho(text,jsonb,text)'))) is distinct from 'a24b58818d1a9ce7cfc22d0338b3270c' then raise exception 'Base de compras mudou: public.fn_compras_salvar_cotacao_rascunho(text,jsonb,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_fila_revisao_comercial(text,text,text)'))) is distinct from 'cc58977dd6d258a113a34134bd135f4f' then raise exception 'Base de compras mudou: public.fn_gestao_fila_revisao_comercial(text,text,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_decisao_interna_registrar(text,text)'))) is distinct from '9606cb3628212110ae451386740678da' then raise exception 'Base de compras mudou: public.fn_gestao_pedido_decisao_interna_registrar(text,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_decisao_manual_comercial(bigint,bigint,text,text)'))) is distinct from 'dc7f0fdc876eef74164b2e95b64e9bda' then raise exception 'Base de compras mudou: public.fn_gestao_pedido_decisao_manual_comercial(bigint,bigint,text,text)'; end if;
if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'))) is distinct from 'ab54c203ff9d675cf203ff3995d0f3b9' then raise exception 'Base de gravação do comprador mudou'; end if;
end $cass_base$;
create table painel.compras_enderecos_entrega (
 filial text primary key check(filial in ('BDS','CG','RIO','CX','PG','AN','CASSILANDIA')),
 endereco text not null check(char_length(btrim(endereco)) between 1 and 250)
);
alter table painel.compras_enderecos_entrega enable row level security;
revoke all on painel.compras_enderecos_entrega from public,anon,authenticated;
insert into painel.compras_enderecos_entrega(filial,endereco) values
 ('BDS','Av. Vereador Rogério Francisco Santana, 1415, Centro · Bandeirantes/MS · CEP 79430-005'),
 ('CG','Av. Coronel Antonino, 1429, Coronel Antonino · Campo Grande/MS · CEP 79022-000'),
 ('RIO','Rua Porfírio Gonçalves, 1091, Centro · Rio Verde de Mato Grosso/MS · CEP 79480-000'),
 ('CX','Av. Virgínia Ferreira, 2085, Morada Altos São Pedro · Coxim/MS · CEP 79400-000'),
 ('PG','Rua Diamantino, s/n, Centro · Pedro Gomes/MS · CEP 79410-000'),
 ('AN','Av. da Integração, 711, Centro · Anastácio/MS · CEP 79210-000'),
 ('CASSILANDIA','Av. Presidente Dutra, 3133, Bom Jesus da Lapa · Cassilândia/MS · CEP 79543-041');

create function public.compras_enderecos_entrega()
returns table(filial text,endereco text)
language sql stable security definer set search_path to '' set statement_timeout to '5s'
as $addr$
 select a.filial,a.endereco from painel.compras_enderecos_entrega a
 where (select auth.uid()) is not null and (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo)
 or a.filial=any(public.compras_minhas_filiais()))
 order by a.filial
$addr$;
revoke all on function public.compras_enderecos_entrega() from public,anon,authenticated;
grant execute on function public.compras_enderecos_entrega() to authenticated;

create function painel.compras_endereco_snapshot(p_filial text,p_itens jsonb,p_anterior jsonb)
returns jsonb language plpgsql stable set search_path to ''
as $addr$
declare v_address jsonb; v_text text; v_header jsonb; v_first jsonb;
begin
 if p_filial='REDE' then return p_itens; end if;
 if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens)<1 then
  raise exception 'Pedido sem itens válidos' using errcode='22023';
 end if;
 if p_anterior is null then
  select a.endereco into v_text from painel.compras_enderecos_entrega a where a.filial=p_filial;
  if v_text is null then raise exception 'Endereço de entrega da filial não configurado' using errcode='22023'; end if;
  v_address:=to_jsonb(v_text);
 else
  v_address:=p_anterior#>'{0,cabecalho_web,endereco_entrega}';
 end if;
 v_first:=p_itens->0;
 v_header:=v_first->'cabecalho_web';
 if v_header is not null and jsonb_typeof(v_header) is distinct from 'object' then
  raise exception 'Cabeçalho inválido' using errcode='22023';
 end if;
 v_header:=coalesce(v_header,'{}'::jsonb)-'endereco_entrega';
 if v_address is not null then v_header:=v_header||jsonb_build_object('endereco_entrega',v_address); end if;
 v_first:=case when v_header='{}'::jsonb and p_anterior is not null and p_anterior#>'{0,cabecalho_web}' is null
  then v_first-'cabecalho_web' else v_first||jsonb_build_object('cabecalho_web',v_header) end;
 return jsonb_set(p_itens,'{0}',v_first,false);
end $addr$;
revoke all on function painel.compras_endereco_snapshot(text,jsonb,jsonb) from public,anon,authenticated;

alter table public.compras_cotacao_rascunhos drop constraint compras_cotacao_rascunhos_filial_check;
alter table public.compras_cotacao_rascunhos add constraint compras_cotacao_rascunhos_filial_check check (filial in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA')) not valid;
alter table public.compras_cotacao_rascunhos validate constraint compras_cotacao_rascunhos_filial_check;
CREATE OR REPLACE FUNCTION painel.compras_catalogo_fornecedores_rede(p_filial text)
 RETURNS TABLE(codigo text, nome text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 WITH fonte AS (
  SELECT btrim(o.fornecedor_codigo::text) codigo, btrim(o.fornecedor_nome) nome,
   upper(regexp_replace(btrim(o.fornecedor_nome),'[[:space:]]+',' ','g')) nome_normalizado, o.filial_nf=p_filial local
  FROM painel.alex_pedidos_em_aberto o
  WHERE (o.filial_nf IN ('BDS','CG','RIO','CX','PG','AN') OR (p_filial='CASSILANDIA' AND o.filial_nf='CASSILANDIA'))
   AND nullif(btrim(o.fornecedor_codigo::text),'') IS NOT NULL
   AND nullif(btrim(o.fornecedor_nome),'') IS NOT NULL
 ), agrupado AS (
  SELECT s.codigo,min(s.nome COLLATE "C") nome_rede,
   min(s.nome COLLATE "C") FILTER(WHERE s.local) nome_local,
   count(DISTINCT s.nome_normalizado) nomes_rede,
   count(DISTINCT s.nome_normalizado) FILTER(WHERE s.local) nomes_locais
  FROM fonte s GROUP BY s.codigo
 ), historico AS (
  SELECT btrim(h.fornecedor_codigo::text) codigo,min(btrim(h.fornecedor_nome) COLLATE "C") nome
  FROM painel.alex_rpa_pedidos_compra h
  WHERE nullif(btrim(h.fornecedor_codigo::text),'') IS NOT NULL
   AND nullif(btrim(h.fornecedor_nome),'') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM agrupado g WHERE g.codigo=btrim(h.fornecedor_codigo::text))
  GROUP BY 1
  HAVING count(DISTINCT upper(regexp_replace(btrim(h.fornecedor_nome),'[[:space:]]+',' ','g')))=1
 )
 SELECT g.codigo,CASE WHEN g.nomes_locais=1 THEN g.nome_local ELSE g.nome_rede END
 FROM agrupado g
 WHERE p_filial IN ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA')
 AND (g.nomes_locais=1 OR g.nomes_rede=1)
 UNION ALL
 SELECT h.codigo,h.nome FROM historico h
 WHERE p_filial IN ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA');
$function$;

CREATE OR REPLACE FUNCTION public.fn_compras_fornecedores_pedidos_web(p_filial text)
 RETURNS TABLE(codigo text, nome text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
begin
  if not exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
    raise exception 'Acesso restrito' using errcode='42501';
  end if;
  if p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA') then
    raise exception 'Filial inválida' using errcode='22023';
  end if;
  return query select f.codigo,f.nome
  from painel.compras_catalogo_fornecedores_rede(p_filial) f
  order by f.nome,f.codigo;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_compras_salvar_cotacao_rascunho(p_filial text, p_itens jsonb, p_observacao text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_n integer;
  v_ok boolean;
  v_total numeric;
  v_id bigint;
begin
  if v_user is null or not exists(
    select 1 from public.profiles p where p.id=v_user and p.role='master' and p.ativo
  ) then
    raise exception 'Somente Master ativo pode salvar rascunhos' using errcode='42501';
  end if;
  if p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA')
     or p_itens is null or jsonb_typeof(p_itens)<>'array'
     or jsonb_array_length(p_itens) not between 1 and 40
     or char_length(coalesce(p_observacao,''))>500 then
    raise exception 'Rascunho inválido' using errcode='22023';
  end if;
  if not painel.compras_custos_informados_validos(p_itens) then
    raise exception 'Confira os valores informados de impostos e frete' using errcode='22023';
  end if;
  with linhas as (
    select produto_codigo, quantidade, custo_unitario, desconto_percentual
    from jsonb_to_recordset(p_itens) as x(
      produto_codigo text, quantidade numeric, custo_unitario numeric, desconto_percentual numeric
    )
  )
  select count(*),
    coalesce(bool_and(
      l.produto_codigo is not null and char_length(l.produto_codigo) between 1 and 150
      and l.quantidade is not null and l.quantidade>0 and l.quantidade<=100000000
      and trunc(l.quantidade)=l.quantidade
      and l.custo_unitario is not null and l.custo_unitario>=0 and l.custo_unitario<=100000000
      and l.desconto_percentual is not null and l.desconto_percentual between 0 and 100
      and (
        exists (select 1 from painel.produtos p where p.produto_cod=l.produto_codigo)
        or (p_filial<>'REDE' and exists (
          select 1 from public.compras_despesa_catalogo_237 d where d.codigo::text=l.produto_codigo and d.tipo in ('SERV','MAT')
        ))
      )
    ),false),
    sum(round(l.quantidade*l.custo_unitario*(1-l.desconto_percentual/100),2))
  into v_n,v_ok,v_total from linhas l;
  if not v_ok or v_n<>jsonb_array_length(p_itens)
     or v_total is null or v_total>100000000000 then
    raise exception 'Itens inválidos ou não cadastrados' using errcode='22023';
  end if;
  p_itens:=painel.compras_endereco_snapshot(p_filial,p_itens,null);
  insert into public.compras_cotacao_rascunhos (filial,itens,total,observacao,criado_por)
  values (p_filial,p_itens,v_total,nullif(btrim(coalesce(p_observacao,'')),''),v_user)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fn_gestao_fila_revisao_comercial(p_estado text, p_filial text, p_busca text)
 RETURNS TABLE(cotacao_id bigint, filial text, total numeric, fornecedor text, itens integer, estado text, registrado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
  raise exception 'Master ativo obrigatório' using errcode='42501';
 end if;
 if (p_estado is not null and p_estado not in ('EM_REVISAO','AUTORIZADO_SISCOM','REPROVADO')) or
    (p_filial is not null and p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA')) or length(coalesce(p_busca,''))>80 then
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
$function$;

CREATE OR REPLACE FUNCTION public.fn_gestao_pedido_decisao_interna_registrar(p_envelope text, p_assinatura text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '15s'
 SET lock_timeout TO '3s'
AS $function$
declare
 u uuid:=(select auth.uid()); k text; x jsonb; req uuid; comercial jsonb; data_base date;
 hoje date:=(now() at time zone 'America/Campo_Grande')::date; mes date; ms numeric;
 decisao text; razoes jsonb; filial text; itens jsonb; obs text; q bigint; i bigint; e bigint; op jsonb;
 anterior painel.gestao_pedido_decisao_interna%rowtype;
begin
 if u is null or not exists(select 1 from public.profiles p where p.id=u and p.role='master' and p.ativo) then
  raise exception 'Master ativo obrigatório' using errcode='42501';
 end if;
 if p_envelope is null or octet_length(p_envelope)>150000 or p_assinatura is null or p_assinatura !~ '^[0-9a-f]{64}$' then
  raise exception 'Decisão não autenticada' using errcode='42501';
 end if;
 select decrypted_secret into k from vault.decrypted_secrets where name='sosal_internal_order_hmac';
 if k is null or k !~ '^[0-9a-f]{64}$' or extensions.digest(decode(p_assinatura,'hex'),'sha256') is distinct from
     extensions.digest(extensions.hmac(convert_to(p_envelope,'UTF8'),convert_to(k,'UTF8'),'sha256'),'sha256') then
  raise exception 'Decisão não autenticada' using errcode='42501';
 end if;
 x:=p_envelope::jsonb;
 if x->>'v' is distinct from '1' or x->>'user' is distinct from u::text then raise exception 'Identidade da decisão divergente' using errcode='42501'; end if;
 req:=(x->>'request')::uuid; ms:=(x->>'issued')::numeric; data_base:=(x->>'base')::date; mes:=(x->>'month')::date;
 comercial:=x->'commercial'; filial:=comercial->>'filial'; itens:=comercial->'itens'; obs:=comercial->>'observacao';
 decisao:=x#>>'{decision,status}'; razoes:=x#>'{decision,reasons}';
 if req is null or ms is null or abs(extract(epoch from clock_timestamp())*1000-ms)>120000 or
    data_base is distinct from hoje or mes is distinct from (date_trunc('month',hoje)+interval '1 month')::date or
    jsonb_typeof(itens) is distinct from 'array' or filial is null or filial not in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA') or
    decisao is null or decisao not in ('APROVADO_INTERNO','REPROVADO','EM_ANALISE') or jsonb_typeof(razoes) is distinct from 'array' then
  raise exception 'Dados da decisão inválidos ou vencidos' using errcode='22023';
 end if;
 if filial='CASSILANDIA' and (decisao<>'EM_ANALISE' or exists(select 1 from jsonb_array_elements(itens) a where coalesce(jsonb_typeof(a->'rateio_filiais'),'null')<>'null')) then
  raise exception 'Cassilândia aceita pedido individual em revisão' using errcode='22023';
 end if;
 if jsonb_array_length(itens) not between 1 and 40 or
    (select count(distinct a->>'produto_codigo') from jsonb_array_elements(itens) a)<>jsonb_array_length(itens) then
  raise exception 'Itens ausentes ou duplicados' using errcode='22023';
 end if;
 if filial='REDE' and exists(select 1 from jsonb_array_elements(itens) a where case
  when jsonb_typeof(a->'rateio_filiais')='array' then jsonb_array_length(a->'rateio_filiais')<>6 or
   exists(select 1 from jsonb_array_elements(a->'rateio_filiais') v where case when jsonb_typeof(v)='number' then
    (v::text)::numeric<0 or trunc((v::text)::numeric)<>(v::text)::numeric else true end) or
   (select sum((v::text)::numeric) from jsonb_array_elements(a->'rateio_filiais') v) is distinct from (a->>'quantidade')::numeric
  else true end) then raise exception 'Rateio integral entre as seis filiais obrigatório' using errcode='22023'; end if;
 -- Serializa a decisão final e evita consumir duas vezes a mesma folga indicativa.
 perform pg_advisory_xact_lock(74231009);
 select * into anterior from painel.gestao_pedido_decisao_interna a where a.usuario=u and a.requisicao=req;
 if found then
  if anterior.comercial is distinct from comercial then raise exception 'Requisição já usada com outros dados' using errcode='22023'; end if;
  return jsonb_build_object('estado',anterior.estado,'motivos',anterior.motivos,'cotacao_id',anterior.cotacao_id,'pedido_id',anterior.pedido_id);
 end if;
 -- K24 do cenário indicativo não tem cobertura para compromissos Web isolados.
 if decisao='APROVADO_INTERNO' and (filial='REDE' or exists(select 1 from public.fn_gestao_pedido_interno_compromissos(mes,mes) w where w.valor>0)) then
  decisao:='EM_ANALISE'; razoes:='["COMPROMISSOS_ALTERADOS"]'::jsonb;
 end if;
 if decisao='APROVADO_INTERNO' then
  op:=public.fn_gestao_pedido_operacional_criar(req,filial,itens,obs);
  q:=(op->>'cotacao_id')::bigint; i:=(op->>'pedido_id')::bigint;
  if not exists(select 1 from painel.gestao_pedido_interno p where p.id=i and p.total=(x#>>'{decision,total}')::numeric
   and jsonb_typeof(x->'classification')='array'
   and jsonb_array_length(x->'classification')=jsonb_array_length(p.itens)
   and not exists(
     select 1 from jsonb_to_recordset(p.itens) v(produto_codigo text,subgrupo text,linha int)
     where not exists(select 1 from jsonb_to_recordset(x->'classification') a(produto_codigo text,subgrupo text)
                       where a.produto_codigo=v.produto_codigo and a.subgrupo=v.subgrupo and left(a.subgrupo,1)=v.linha::text))) then
   raise exception 'Total negociado mudou' using errcode='22023';
  end if;
  select p.revisao_id into e from painel.gestao_pedido_interno p where p.id=i;
 else
  q:=public.fn_compras_salvar_cotacao_rascunho(filial,itens,obs);
  e:=public.fn_gestao_pedido_revisao_registrar(q,0,'ENVIAR','Análise automática interna: conferir cadastro, giro, caixa ou verba indicativa');
  if decisao='REPROVADO' then
   e:=public.fn_gestao_pedido_revisao_registrar(q,e,'DEVOLVER','Reprovado na análise automática interna; consulte os motivos registrados');
  end if;
 end if;
 insert into painel.gestao_pedido_decisao_interna(usuario,requisicao,comercial,cotacao_id,pedido_id,revisao_id,data_base,competencia,estado,motivos)
 values(u,req,comercial,q,i,e,data_base,mes,decisao,razoes);
 return jsonb_build_object('estado',decisao,'motivos',razoes,'cotacao_id',q,'pedido_id',i);
end $function$;

CREATE OR REPLACE FUNCTION public.fn_gestao_pedido_decisao_manual_comercial(p_id bigint, p_esperado bigint, p_acao text, p_motivo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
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
  if q.filial not in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA') or q.total is null or q.total<=0 or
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
$function$;

CREATE OR REPLACE FUNCTION public.compras_comprador_gravar(p_requisicao uuid, p_filial text, p_fornecedor text, p_frete text, p_condicao text, p_entrega date, p_itens jsonb, p_observacao text, p_enviar boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare u uuid:=auth.uid(); itens jsonb; total numeric; cotacao bigint; v_fornecedor text; v_nome text; existente public.compras_cotacao_rascunhos%rowtype;
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 if p_requisicao is null or p_enviar is null or p_frete is null or p_frete not in ('CIF','FOB') or length(trim(coalesce(p_condicao,''))) not between 1 and 120 or p_entrega is null or length(coalesce(p_observacao,''))>500 or jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'Cabeçalho inválido' using errcode='22023'; end if;
 if jsonb_array_length(p_itens) not between 1 and 40 or octet_length(p_itens::text)>20000 then raise exception 'Revise os itens' using errcode='22023'; end if;
 if not painel.compras_custos_informados_validos(p_itens) then raise exception 'Confira os valores informados de impostos e frete' using errcode='22023'; end if;
 select s.nome into v_fornecedor from painel.compras_catalogo_fornecedores_rede(p_filial) s where s.codigo=btrim(p_fornecedor);
 if v_fornecedor is null then raise exception 'Fornecedor não localizado no catálogo ou código com cadastro divergente' using errcode='22023'; end if;
 select c.nome into v_nome from erp.cadastros_autorizados c where c.usuario_id=u and c.status='ativado' and c.area='compras';
 with entrada as (select * from jsonb_to_recordset(p_itens) as x(codigo text,quantidade numeric,custo numeric,desconto numeric,cabecalho_web jsonb))
 select jsonb_agg((case when e.cabecalho_web is null then '{}'::jsonb else jsonb_build_object('cabecalho_web',e.cabecalho_web) end) || jsonb_build_object('produto_codigo',e.codigo,'descricao',p.descricao,'quantidade',e.quantidade,'custo_unitario',e.custo,'desconto_percentual',coalesce(e.desconto,0),'marca',p.marca,'fornecedor',v_fornecedor,'comprador',v_nome,'frete',p_frete,'condicao_pagamento',trim(p_condicao),'prazo_entrega_dias',greatest(p_entrega-current_date,0),'chegada_prevista',p_entrega,'rateio_filiais',null) order by (e.cabecalho_web is null),e.codigo),sum(round(e.quantidade*e.custo*(1-coalesce(e.desconto,0)/100),2))
 into itens,total from entrada e join (
      select p.produto_cod,p.descricao,p.marca,p.fornecedor,p.grupo_subgrupo,p.linha
      from painel.produtos p
      union all
      select d.codigo::text,d.descricao::text,null::text,null::text,
        case d.tipo when 'SERV' then 'SERVIÇOS' else 'MATERIAIS DE DESPESA' end,null::integer
      from public.compras_despesa_catalogo_237 d
      where d.tipo in ('SERV','MAT')
        and not exists(select 1 from painel.produtos p where p.produto_cod=d.codigo::text)
    ) p on p.produto_cod=e.codigo
 where (p_filial<>'REDE' or p.grupo_subgrupo is null or p.grupo_subgrupo not in ('SERVIÇOS','MATERIAIS DE DESPESA')) and coalesce(e.desconto,0) between 0 and 100 and (e.cabecalho_web is null or (jsonb_typeof(e.cabecalho_web)='object' and (e.cabecalho_web - array['data_pedido','finalidade','fornecedor_codigo','transportadora','endereco_entrega','informacoes_fiscais','custos_informados_centavos','parcelas','primeira','intervalo','condicao_digitada','data_entrega_digitada'])='{}'::jsonb)) and e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
 having count(*)=jsonb_array_length(p_itens) and count(distinct e.codigo)=count(*);
 if itens is null or total<=0 or total>100000000000 then raise exception 'Itens inválidos ou duplicados' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_requisicao::text,1));
 select m.cotacao_id into cotacao from erp.comprador_envios m where m.usuario_id=u and m.requisicao=p_requisicao;
 if cotacao is null then
   itens:=painel.compras_endereco_snapshot(p_filial,itens,null);
   insert into public.compras_cotacao_rascunhos(filial,itens,total,observacao,criado_por) values(p_filial,itens,total,p_observacao,u) returning id into cotacao;
   insert into erp.comprador_envios values(u,p_requisicao,cotacao);
 else
   select * into existente from public.compras_cotacao_rascunhos where id=cotacao for update;
   itens:=painel.compras_endereco_snapshot(p_filial,itens,existente.itens);
   if existente.filial<>p_filial or existente.itens is distinct from itens or existente.observacao is distinct from p_observacao then raise exception 'Requisição reutilizada com alterações' using errcode='22023'; end if;
 end if;
 if p_enviar and not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=cotacao) then
   insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(cotacao,'EM_REVISAO','Pedido enviado pelo comprador para análise do Master',u);
 end if;
 return cotacao;
end; $function$;

notify pgrst,'reload schema';
