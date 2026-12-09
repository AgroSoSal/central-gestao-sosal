-- Contrato de aprovação interna. Não aplica premissas de teste nem cria reserva ou vínculo.
-- Provisionar no Vault: sosal_internal_order_hmac (64 caracteres hex, mesma variável da Vercel).
set local lock_timeout='3s';
create table painel.gestao_pedido_decisao_interna (
 usuario uuid not null, requisicao uuid not null, comercial jsonb not null,
 cotacao_id bigint not null unique references public.compras_cotacao_rascunhos(id),
 pedido_id bigint unique references painel.gestao_pedido_interno(id),
 revisao_id bigint not null references painel.gestao_pedido_revisoes(id),
 data_base date not null, competencia date not null,
 estado text not null check (estado in ('APROVADO_INTERNO','REPROVADO','EM_ANALISE')),
 motivos jsonb not null check (jsonb_typeof(motivos)='array'),
 decidido_em timestamptz not null default now(),
 primary key(usuario,requisicao),
 check ((pedido_id is not null)=(estado='APROVADO_INTERNO'))
);
alter table painel.gestao_pedido_decisao_interna enable row level security;
revoke all on painel.gestao_pedido_decisao_interna from public,anon,authenticated;
create index gestao_pedido_decisao_interna_recente on painel.gestao_pedido_decisao_interna(decidido_em desc);

create function public.fn_gestao_pedido_decisao_interna_registrar(p_envelope text,p_assinatura text)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='15s' set lock_timeout='3s' as $$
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
    jsonb_typeof(itens) is distinct from 'array' or filial is null or filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') or
    decisao is null or decisao not in ('APROVADO_INTERNO','REPROVADO','EM_ANALISE') or jsonb_typeof(razoes) is distinct from 'array' then
  raise exception 'Dados da decisão inválidos ou vencidos' using errcode='22023';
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
end $$;
revoke all on function public.fn_gestao_pedido_decisao_interna_registrar(text,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_decisao_interna_registrar(text,text) to authenticated;

create function public.fn_gestao_pedidos_decisao_interna_listar()
returns table(cotacao_id bigint,pedido_id bigint,filial text,total numeric,fornecedor text,itens integer,estado text,motivos jsonb,registrado_em timestamptz)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
  raise exception 'Master ativo obrigatório' using errcode='42501';
 end if;
 return query
 select a.cotacao_id,a.pedido_id,q.filial,q.total,q.itens->0->>'fornecedor',jsonb_array_length(q.itens),a.estado,a.motivos,a.decidido_em
 from painel.gestao_pedido_decisao_interna a join public.compras_cotacao_rascunhos q on q.id=a.cotacao_id
 where a.revisao_id=(select r.id from painel.gestao_pedido_revisoes r where r.cotacao_id=a.cotacao_id order by r.id desc limit 1)
 order by a.decidido_em desc limit 200;
end $$;
revoke all on function public.fn_gestao_pedidos_decisao_interna_listar() from public,anon,authenticated;
grant execute on function public.fn_gestao_pedidos_decisao_interna_listar() to authenticated;
