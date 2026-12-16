set local lock_timeout='3s';
set local statement_timeout='45s';
lock table painel.gestao_pedido_revisoes in share row exclusive mode;
do $base$ begin
if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_decisao_interna_registrar(text,text)'))) is distinct from '0495798d104a73ef89067be9bd8e6e14' then raise exception 'Base de gravação mudou: public.fn_gestao_pedido_decisao_interna_registrar(text,text)'; end if;
if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_decisao_interna_registrar(jsonb)'))) is distinct from '94ca75554927111efacb485c7723c14e' then raise exception 'Base de gravação mudou: public.fn_gestao_pedido_decisao_interna_registrar(jsonb)'; end if;
if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_fila_revisao_comercial(text,text,text)'))) is distinct from '3f085e5b7fef9b22d5d7e35281617572' then raise exception 'Base de gravação mudou: public.fn_gestao_fila_revisao_comercial(text,text,text)'; end if;
end $base$;
-- Portal numbering pilot: only Bandeirantes has a confirmed cutoff.
create table painel.compras_pedido_sequencias (
 filial text primary key check(filial in ('BDS','CG','RIO','CX','PG','AN','CASSILANDIA')),
 ultimo_numero bigint not null check(ultimo_numero>=0),
 ultimo_siscom_homologado bigint not null check(ultimo_siscom_homologado>=0),
 atualizado_em timestamptz not null default now(),
 check(ultimo_numero>=ultimo_siscom_homologado)
);
create table painel.compras_pedido_numeros (
 cotacao_id bigint primary key references public.compras_cotacao_rascunhos(id),
 filial text not null references painel.compras_pedido_sequencias(filial),
 numero bigint not null check(numero>0),
 registrado_em timestamptz not null default now(),
 unique(filial,numero)
);
alter table painel.compras_pedido_sequencias enable row level security;
alter table painel.compras_pedido_numeros enable row level security;
revoke all on painel.compras_pedido_sequencias,painel.compras_pedido_numeros from public,anon,authenticated;

create function painel.compras_numerar_pedido_enviado()
returns trigger language plpgsql security definer set search_path to ''
as $pilot$
declare f text; n bigint;
begin
 select q.filial into f from public.compras_cotacao_rascunhos q where q.id=new.cotacao_id and q.tipo_pedido='Mercadoria';
 if not found or f='REDE' or exists(select 1 from painel.compras_pedido_numeros w where w.cotacao_id=new.cotacao_id) then return new; end if;
 perform 1 from painel.compras_pedido_sequencias s where s.filial=f for update;
 if not found then return new; end if;
 if exists(select 1 from painel.compras_pedido_numeros w where w.cotacao_id=new.cotacao_id) then return new; end if;
 update painel.compras_pedido_sequencias s set ultimo_numero=s.ultimo_numero+1,atualizado_em=clock_timestamp()
 where s.filial=f returning s.ultimo_numero into n;
 insert into painel.compras_pedido_numeros(cotacao_id,filial,numero) values(new.cotacao_id,f,n);
 return new;
end $pilot$;
revoke all on function painel.compras_numerar_pedido_enviado() from public,anon,authenticated;

create trigger compras_numerar_pedido_enviado after insert on painel.gestao_pedido_revisoes
 for each row when (new.estado='EM_REVISAO') execute function painel.compras_numerar_pedido_enviado();

create function public.compras_numeros_portal(p_ids bigint[])
returns table(cotacao_id bigint,numero bigint)
language sql stable security definer set search_path to '' set statement_timeout to '5s'
as $pilot$
 select n.cotacao_id,n.numero from painel.compras_pedido_numeros n
 where (select auth.uid()) is not null and cardinality(p_ids) between 1 and 200 and n.cotacao_id=any(p_ids)
 and (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo)
      or n.filial=any(public.compras_minhas_filiais()))
$pilot$;
revoke all on function public.compras_numeros_portal(bigint[]) from public,anon,authenticated;
grant execute on function public.compras_numeros_portal(bigint[]) to authenticated;

do $cutover$ begin
 if coalesce((select max(pedido::bigint) from painel.alex_rpa_pedidos_compra
   where loja_origem='SO SAL' and pedido~'^[0-9]{1,16}$'),0)<>13713 then
  raise exception 'Último número importado de Bandeirantes diverge do fechamento homologado (13713)';
 end if;
 if exists (
   select 1 from public.compras_cotacao_rascunhos q
   join lateral (select r.estado from painel.gestao_pedido_revisoes r where r.cotacao_id=q.id order by r.id desc limit 1) last on true
   where q.filial='BDS' and q.tipo_pedido='Mercadoria' and last.estado in ('EM_REVISAO','AUTORIZADO_SISCOM','AGUARDANDO_VERBA')
   and not exists(select 1 from painel.gestao_cotacao_pedido_siscom s where s.cotacao_id=q.id)
 ) then raise exception 'Há pedido web de Bandeirantes ativo sem número; conciliar antes da virada'; end if;
end $cutover$;
insert into painel.compras_pedido_sequencias(filial,ultimo_numero,ultimo_siscom_homologado) values ('BDS',13713,13713);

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
 -- A trava global permanece somente no caminho legado que usa verba.
 if decisao='APROVADO_INTERNO' then perform pg_advisory_xact_lock(74231009); end if;
 -- Envios normais esperam apenas outra tentativa do mesmo usuário e requisição.
 perform pg_advisory_xact_lock(hashtextextended('sosal:master-order:'||u::text||':'||req::text,0));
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
CREATE OR REPLACE FUNCTION public.fn_gestao_pedido_decisao_interna_registrar(p_lote jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET statement_timeout TO '24s'
 SET lock_timeout TO '3s'
AS $function$
declare x jsonb; signed_payload jsonb; response jsonb; result jsonb:='[]'::jsonb; f text; seen text[]:=array[]::text[]; seen_req uuid[]:=array[]::uuid[]; req uuid;
begin
 if jsonb_typeof(p_lote) is distinct from 'array' or octet_length(p_lote::text)>900000 then raise exception 'Lote inválido' using errcode='22023'; end if;
 if jsonb_array_length(p_lote) not between 2 and 6 then raise exception 'Selecione de duas a seis filiais' using errcode='22023'; end if;
 for x in select value from jsonb_array_elements(p_lote) order by ((value->>'p_envelope')::jsonb#>>'{commercial,filial}'), ((value->>'p_envelope')::jsonb->>'request') loop
  signed_payload:=(x->>'p_envelope')::jsonb;
  f:=signed_payload#>>'{commercial,filial}'; req:=(signed_payload->>'request')::uuid;
  if req is null or req=any(seen_req) or f is null or f not in ('BDS','CG','RIO','CX','PG','AN') or f=any(seen) or (signed_payload#>>'{decision,status}') is distinct from 'EM_ANALISE' then raise exception 'Filial ou decisão inválida no lote' using errcode='22023'; end if;
  seen:=array_append(seen,f); seen_req:=array_append(seen_req,req);
  if not exists(select 1 from public.fn_compras_fornecedores_pedidos_web(f) s
    where s.codigo=signed_payload#>>'{commercial,itens,0,cabecalho_web,fornecedor_codigo}'
      and upper(regexp_replace(trim(s.nome),'[[:space:]]+',' ','g'))=upper(regexp_replace(trim(signed_payload#>>'{commercial,itens,0,fornecedor}'),'[[:space:]]+',' ','g'))) then
    raise exception 'Fornecedor divergente na filial' using errcode='22023';
  end if;
  response:=public.fn_gestao_pedido_decisao_interna_registrar(x->>'p_envelope',x->>'p_assinatura');
  if (response->>'estado') is distinct from 'EM_ANALISE' or response->>'cotacao_id' is null then raise exception 'O lote deve ir integralmente para revisão' using errcode='22023'; end if;
  result:=result||jsonb_build_array(jsonb_build_object('branch',f,'id',(response->>'cotacao_id')::bigint));
 end loop;
 return result;
end $function$;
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
 left join painel.compras_pedido_numeros w on w.cotacao_id=q.id
 where coalesce(q.tipo_pedido,'Mercadoria')='Mercadoria'
  and (p_estado is null or r.estado=p_estado) and (p_filial is null or q.filial=p_filial)
  and (nullif(btrim(p_busca),'') is null or strpos(q.id::text,btrim(p_busca))>0 or w.numero::text=btrim(p_busca) or strpos(lower(coalesce(q.itens->0->>'fornecedor','')),lower(btrim(p_busca)))>0)
  and (r.estado<>'EM_REVISAO' or not exists(select 1 from painel.gestao_cotacao_pedido_siscom s where s.cotacao_id=q.id))
 order by r.id desc limit 200;
end
$function$;
notify pgrst,'reload schema';
