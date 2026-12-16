begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.compras_rascunho_preparo(text,text,uuid,jsonb)'))) is distinct from '29cfc180fdde0bd1a73790c52252ddbc' then raise exception 'Definição mudou: compras_rascunho_preparo(text,text,uuid,jsonb)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_indicadores_item(text,text)'))) is distinct from '72449a63dc8841ed48233c3fd1ff1b00' then raise exception 'Definição mudou: compras_indicadores_item(text,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_reposicao_operacional(text,date)'))) is distinct from 'ae31c9198bd8bf6ed7b72c6b1621a27d' then raise exception 'Definição mudou: compras_reposicao_operacional(text,date)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'))) is distinct from 'e422437f92cb121dec9b14b7dafda009' then raise exception 'Definição mudou: compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_decisao_interna_registrar(text,text)'))) is distinct from '6a241e974e73ecafb4bf40ae076b4ab0' then raise exception 'Definição mudou: fn_gestao_pedido_decisao_interna_registrar(text,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_gravar(jsonb)'))) is distinct from '93698766247f535814875c08485c0d19' then raise exception 'Definição mudou: compras_comprador_gravar(jsonb)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_decisao_interna_registrar(jsonb)'))) is distinct from '3c7c12c75a2a80bb4d151c611c0a7b80' then raise exception 'Definição mudou: fn_gestao_pedido_decisao_interna_registrar(jsonb)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_enviar_rascunho(bigint)'))) is distinct from '5b7f38a7eb5863f08c7ba9a82403111d' then raise exception 'Definição mudou: compras_comprador_enviar_rascunho(bigint)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_gestao_pedido_revisao_registrar(bigint,bigint,text,text)'))) is distinct from '9585aca338c233b115a24b298d6c1e7d' then raise exception 'Definição mudou: fn_gestao_pedido_revisao_registrar(bigint,bigint,text,text)'; end if;
end $guard$;

create function painel.compras_vendedor_fornecedor_valido(p_itens jsonb)
returns boolean language sql immutable set search_path to 'pg_catalog' as $seller$
 select coalesce(jsonb_typeof(p_itens#>'{0,cabecalho_web,vendedor_fornecedor}')='string'
  and char_length(p_itens#>>'{0,cabecalho_web,vendedor_fornecedor}') between 1 and 120
  and (p_itens#>>'{0,cabecalho_web,vendedor_fornecedor}') !~ '[[:cntrl:]]'
  and btrim(p_itens#>>'{0,cabecalho_web,vendedor_fornecedor}')=p_itens#>>'{0,cabecalho_web,vendedor_fornecedor}',false)
$seller$;
revoke all on function painel.compras_vendedor_fornecedor_valido(jsonb) from public,anon,authenticated;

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
 if not painel.compras_dados_despesa_validos(p_itens) then raise exception 'Confira o centro de custo e a opção de venda casada.' using errcode='22023'; end if;
 select s.nome into v_fornecedor from painel.compras_catalogo_fornecedores_rede(p_filial) s where s.codigo=btrim(p_fornecedor);
 if v_fornecedor is null then raise exception 'Fornecedor não localizado no catálogo ou código com cadastro divergente' using errcode='22023'; end if;
 select c.nome into v_nome from erp.cadastros_autorizados c where c.usuario_id=u and c.status='ativado' and c.area='compras';
 with entrada as (select * from jsonb_to_recordset(p_itens) as x(codigo text,quantidade numeric,custo numeric,desconto numeric,cabecalho_web jsonb,unidade_medida jsonb))
 select jsonb_agg((case when e.cabecalho_web is null then '{}'::jsonb else jsonb_build_object('cabecalho_web',e.cabecalho_web) end) || (case when e.unidade_medida is null then '{}'::jsonb else jsonb_build_object('unidade_medida',e.unidade_medida) end) || jsonb_build_object('produto_codigo',e.codigo,'descricao',p.descricao,'quantidade',e.quantidade,'custo_unitario',e.custo,'desconto_percentual',coalesce(e.desconto,0),'marca',p.marca,'fornecedor',v_fornecedor,'comprador',v_nome,'frete',p_frete,'condicao_pagamento',trim(p_condicao),'prazo_entrega_dias',greatest(p_entrega-current_date,0),'chegada_prevista',p_entrega,'rateio_filiais',null) order by (e.cabecalho_web is null),e.codigo),sum(round(e.quantidade*e.custo*(1-coalesce(e.desconto,0)/100),2))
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
 where (p_filial<>'REDE' or p.grupo_subgrupo is null or p.grupo_subgrupo not in ('SERVIÇOS','MATERIAIS DE DESPESA')) and coalesce(e.desconto,0) between 0 and 100 and (e.cabecalho_web is null or (jsonb_typeof(e.cabecalho_web)='object' and (e.cabecalho_web - array['data_pedido','finalidade','fornecedor_codigo','transportadora','endereco_entrega','informacoes_fiscais','custos_informados_centavos','parcelas','primeira','intervalo','condicao_digitada','data_entrega_digitada','centro_custo','venda_casada','vendedor_fornecedor'])='{}'::jsonb)) and (e.unidade_medida is null or (jsonb_typeof(e.unidade_medida)='string' and (e.unidade_medida#>>'{}') ~ '^[A-Z0-9²³ ./-]{1,12}$' and btrim(e.unidade_medida#>>'{}') = (e.unidade_medida#>>'{}'))) and e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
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
   if painel.compras_vendedor_fornecedor_valido(itens) is not true then raise exception 'Informe o vendedor do fornecedor' using errcode='22023'; end if;
   insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(cotacao,'EM_REVISAO','Pedido enviado pelo comprador para análise do Master',u);
 end if;
 return cotacao;
end; $function$;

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
 if painel.compras_vendedor_fornecedor_valido(itens) is not true then raise exception 'Informe o vendedor do fornecedor' using errcode='22023'; end if;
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

CREATE OR REPLACE FUNCTION public.fn_gestao_pedido_revisao_registrar(p_id bigint, p_esperado bigint, p_acao text, p_motivo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
declare q public.compras_cotacao_rascunhos%rowtype; v_id bigint; v_estado text; v_novo text;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_id is null or p_esperado is null or p_esperado<0 or p_motivo is null or length(trim(p_motivo)) not between 5 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 select * into q from public.compras_cotacao_rascunhos r where r.id=p_id and coalesce(r.tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação não encontrada' using errcode='22023'; end if;
 select a.id,a.estado into v_id,v_estado from painel.gestao_pedido_revisoes a where a.cotacao_id=p_id order by a.id desc limit 1;
 if coalesce(v_id,0)<>p_esperado then raise exception 'Versão desatualizada; recarregue' using errcode='40001'; end if;
 v_estado:=coalesce(v_estado,'RASCUNHO');
 v_novo:=case
  when p_acao='ENVIAR' and v_estado in ('RASCUNHO','DEVOLVIDO') then 'EM_REVISAO'
  when p_acao='VALIDAR' and v_estado='EM_REVISAO' then 'AGUARDANDO_VERBA'
  when p_acao='DEVOLVER' and v_estado in ('EM_REVISAO','AGUARDANDO_VERBA') then 'DEVOLVIDO'
  when p_acao='CANCELAR' and v_estado in ('RASCUNHO','EM_REVISAO','DEVOLVIDO','AGUARDANDO_VERBA') then 'CANCELADO'
 end;
 if v_novo is null then raise exception 'Transição inválida; nenhuma autorização criada' using errcode='22023'; end if;
 if v_novo='EM_REVISAO' and v_estado='RASCUNHO' then
  if painel.compras_vendedor_fornecedor_valido(q.itens) is not true then raise exception 'Informe o vendedor do fornecedor' using errcode='22023'; end if;
 end if;
 if v_novo='AGUARDANDO_VERBA' then
  if q.total is null or q.total<=0 or jsonb_typeof(q.itens)<>'array' or jsonb_array_length(q.itens) not between 1 and 40 or exists(
   select 1 from jsonb_array_elements(q.itens) i where
   nullif(trim(i->>'fornecedor'),'') is null or lower(trim(i->>'fornecedor'))='fornecedor a confirmar' or
   nullif(trim(i->>'condicao_pagamento'),'') is null or nullif(trim(i->>'chegada_prevista'),'') is null or
   nullif(trim(i->>'comprador'),'') is null or nullif(trim(i->>'frete'),'') is null or lower(trim(i->>'frete')) not in ('cif','fob')
  ) or (select count(distinct lower(trim(i->>'fornecedor'))) from jsonb_array_elements(q.itens) i)<>1 then raise exception 'Conferir fornecedor único, comprador, frete, chegada e pagamento' using errcode='22023'; end if;
 end if;
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(p_id,v_novo,trim(p_motivo),(select auth.uid())) returning id into v_id;
 return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.compras_comprador_enviar_rascunho(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare cotacao bigint; v_itens jsonb;
begin
 select q.id,q.itens into cotacao,v_itens from public.compras_cotacao_rascunhos q join erp.comprador_envios e on e.cotacao_id=q.id and e.usuario_id=auth.uid()
 where q.id=p_id and q.criado_por=auth.uid() and q.filial=any(public.compras_minhas_filiais()) for update of q;
 if cotacao is null then raise exception 'Rascunho não autorizado' using errcode='42501'; end if;
 if not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=cotacao) then
 if painel.compras_vendedor_fornecedor_valido(v_itens) is not true then raise exception 'Informe o vendedor do fornecedor' using errcode='22023'; end if;
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(cotacao,'EM_REVISAO','Pedido enviado pelo comprador para análise do Master',auth.uid()); end if;
end; $function$;

CREATE OR REPLACE FUNCTION public.compras_comprador_gravar(p_lote jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
 SET statement_timeout TO '24s'
 SET lock_timeout TO '3s'
AS $function$
declare x jsonb; result jsonb:='[]'::jsonb; new_id bigint; f text; seen text[]:=array[]::text[]; seen_req uuid[]:=array[]::uuid[]; req uuid;
begin
 if jsonb_typeof(p_lote) is distinct from 'array' or octet_length(p_lote::text)>155000 then raise exception 'Lote inválido' using errcode='22023'; end if;
 if jsonb_array_length(p_lote) not between 2 and 7 then raise exception 'Selecione de duas a sete filiais' using errcode='22023'; end if;
 for x in select value from jsonb_array_elements(p_lote) order by value->>'p_filial' loop
  f:=x->>'p_filial'; req:=(x->>'p_requisicao')::uuid;
  if req is null or req=any(seen_req) or f is null or f not in ('BDS','CG','RIO','CX','PG','AN','CASSILANDIA') or f=any(seen) then raise exception 'Filial ou solicitação duplicada ou inválida' using errcode='22023'; end if;
  seen:=array_append(seen,f); seen_req:=array_append(seen_req,req);
  if not exists(select 1 from jsonb_array_elements(public.compras_comprador_opcoes(f,'')->'fornecedores') s
    where s->>'codigo'=x->>'p_fornecedor' and upper(regexp_replace(trim(s->>'nome'),'[[:space:]]+',' ','g'))=upper(regexp_replace(trim(x->>'p_nome_fornecedor'),'[[:space:]]+',' ','g'))) then
    raise exception 'Fornecedor divergente na filial' using errcode='22023';
  end if;
  new_id:=public.compras_comprador_gravar(req,f,x->>'p_fornecedor',x->>'p_frete',x->>'p_condicao',(x->>'p_entrega')::date,x->'p_itens',x->>'p_observacao',true);
  result:=result||jsonb_build_array(jsonb_build_object('branch',f,'id',new_id));
 end loop;
 return result;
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
 if jsonb_array_length(p_lote) not between 2 and 7 then raise exception 'Selecione de duas a sete filiais' using errcode='22023'; end if;
 for x in select value from jsonb_array_elements(p_lote) order by ((value->>'p_envelope')::jsonb#>>'{commercial,filial}'), ((value->>'p_envelope')::jsonb->>'request') loop
  signed_payload:=(x->>'p_envelope')::jsonb;
  f:=signed_payload#>>'{commercial,filial}'; req:=(signed_payload->>'request')::uuid;
  if req is null or req=any(seen_req) or f is null or f not in ('BDS','CG','RIO','CX','PG','AN','CASSILANDIA') or f=any(seen) or (signed_payload#>>'{decision,status}') is distinct from 'EM_ANALISE' then raise exception 'Filial ou decisão inválida no lote' using errcode='22023'; end if;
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

CREATE OR REPLACE FUNCTION public.compras_rascunho_preparo(p_acao text, p_filial text, p_id uuid DEFAULT NULL::uuid, p_dados jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
declare u uuid:=auth.uid(); allowed text[]; dest text[]; result jsonb;
begin
 if u is null or not exists(select 1 from auth.users a where a.id=u and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 allowed:=case when erp.master_ativo() then array['REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA'] else public.compras_minhas_filiais() end;
 if (p_filial=any(allowed)) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 if p_acao='listar' then
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'atualizado_em',q.atualizado_em,'titulo',coalesce(nullif(left(btrim(q.dados#>>'{dados,fornecedor}'),120),''),'Fornecedor a confirmar'),'itens',jsonb_array_length(q.dados->'itens')) order by q.atualizado_em desc),'[]'::jsonb)
  into result from painel.compras_rascunhos_preparo q where q.usuario=u and q.filial=p_filial
   and not exists(select 1 from jsonb_array_elements_text(q.dados->'destinos') x(f) where (x.f=any(allowed)) is not true);
  return result;
 end if;
 if p_id is null or p_acao is null or p_acao not in ('salvar','carregar','descartar') then raise exception 'Rascunho inválido' using errcode='22023'; end if;
 if p_acao='carregar' then
  select q.dados into result from painel.compras_rascunhos_preparo q where q.usuario=u and q.id=p_id and q.filial=p_filial
   and not exists(select 1 from jsonb_array_elements_text(q.dados->'destinos') x(f) where (x.f=any(allowed)) is not true);
  if not found then raise exception 'Rascunho não localizado' using errcode='22023'; end if;
  return result;
 end if;
 if p_acao='descartar' then
  delete from painel.compras_rascunhos_preparo q where q.usuario=u and q.id=p_id and q.filial=p_filial
   and (p_dados is null or q.atualizado_em=(p_dados->>'esperado')::timestamptz);
  return to_jsonb(found);
 end if;
 if jsonb_typeof(p_dados) is distinct from 'object' or pg_column_size(p_dados)>=65536
    or p_dados->'v' is distinct from '1'::jsonb or jsonb_typeof(p_dados->'itens') is distinct from 'array'
    or jsonb_typeof(p_dados->'destinos') is distinct from 'array' or jsonb_typeof(p_dados->'dados') is distinct from 'object'
    or jsonb_typeof(p_dados->'quantidades') is distinct from 'object' or jsonb_typeof(p_dados->'custos') is distinct from 'object'
    or jsonb_typeof(p_dados->'lote') is distinct from 'object' then
   raise exception 'Dados do rascunho inválidos' using errcode='22023';
 end if;
 if (p_dados->'dados')?'vendedor_fornecedor' and (
   jsonb_typeof(p_dados#>'{dados,vendedor_fornecedor}') is distinct from 'string'
   or length(p_dados#>>'{dados,vendedor_fornecedor}')>120 or (p_dados#>>'{dados,vendedor_fornecedor}') ~ '[[:cntrl:]]') then
   raise exception 'Confira o nome do vendedor do fornecedor' using errcode='22023';
 end if;
 select array_agg(x.f order by x.n) into dest from jsonb_array_elements_text(p_dados->'destinos') with ordinality x(f,n);
 if coalesce(cardinality(dest),0) not between 1 and 7 or dest[1] is distinct from p_filial or not (dest <@ allowed)
  or array_position(dest,null) is not null or cardinality(dest)<>(select count(distinct a) from unnest(dest) a)
  or (cardinality(dest)>1 and 'REDE'=any(dest)) or jsonb_array_length(p_dados->'itens')>40 then
   raise exception 'Destinos ou itens do rascunho inválidos' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,942881));
 if not exists(select 1 from painel.compras_rascunhos_preparo q where q.usuario=u and q.id=p_id)
    and (select count(*) from painel.compras_rascunhos_preparo q where q.usuario=u)>=30 then
   raise exception 'Limite de 30 rascunhos. Descarte um antes de criar outro.' using errcode='54000';
 end if;
 insert into painel.compras_rascunhos_preparo(usuario,id,filial,dados) values(u,p_id,p_filial,p_dados)
 on conflict(usuario,id) do update set dados=excluded.dados,atualizado_em=clock_timestamp()
 where painel.compras_rascunhos_preparo.filial=excluded.filial
 returning jsonb_build_object('id',id,'atualizado_em',atualizado_em) into result;
 if not found then raise exception 'Filial do rascunho divergente' using errcode='22023'; end if;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.compras_reposicao_operacional(p_filial text, p_data_base date, p_codigo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET statement_timeout TO '25s'
AS $function$
declare dados jsonb; metas jsonb; permitidas text[]:=public.compras_minhas_filiais(); p_codigos text[]:=array[p_codigo];
begin
 if p_codigo is null or p_codigo !~ '^[-A-Za-z0-9._]{1,60}$' then raise exception 'Produto inválido' using errcode='22023'; end if;
 if (p_filial=any(permitidas) or (p_filial='REDE' and cardinality(permitidas)=6)) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 if p_data_base is distinct from (now() at time zone 'America/Campo_Grande')::date then raise exception 'Data-base inválida'; end if;
 with filiais as (
 select * from (values ('BDS','Bandeirantes',0),('CG','Campo Grande',1),('RIO','Rio Verde',2),('CX','Coxim',3),('PG','Pedro Gomes',4),('AN','Anastácio',5)) f(codigo,nome,ordem)
), abc_materializado as materialized (
 select a.produto_cod,a.loja,a.qtde_90d,a.venda_90d,a.custo_90d
 from painel.mv_abc_janelas a join filiais f on f.nome=a.loja
 where a.data_fim=p_data_base-1
), abc_janela as (
 select coalesce((select c.valor::integer from painel.config c where c.chave='abc_janela_dias'),90) dias
), abc_bruto as materialized (
 select v.produto_cod,f.nome loja,sum(v.qtde) qtde_90d,
 case when bool_or(v.vda_bruta is null) then null::numeric else sum(v.vda_bruta) end venda_90d,
 case when bool_or(v.custo_medio is null) then null::numeric else sum(v.custo_medio) end custo_90d,
 bool_or(v.data=p_data_base-1) tem_dia_fechado
 from painel.vendas v join filiais f on f.codigo=v.filial cross join abc_janela j
 where not exists(select 1 from abc_materializado)
   and v.visao='saida' and not v.dev
   and v.data>=p_data_base-j.dias and v.data<p_data_base
 group by v.produto_cod,f.nome
), abc_bruto_lojas as (
 select b.loja from abc_bruto b group by b.loja having bool_or(b.tem_dia_fechado)
), abc_fonte as materialized (
 select a.produto_cod,a.loja,a.qtde_90d,a.venda_90d,a.custo_90d from abc_materializado a
 union all
 select b.produto_cod,b.loja,b.qtde_90d,b.venda_90d,b.custo_90d
 from abc_bruto b join abc_bruto_lojas l using(loja)
), catalogo as materialized (
 select p.produto_cod,p.descricao,p.marca,p.fornecedor,p.grupo_subgrupo,p.linha
 from painel.produtos p where p.linha between 1 and 4 and p.grupo_subgrupo is not null
 and not exists(select 1 from public.otb_classificacao_complementar_produto c where c.produto_cod=p.produto_cod and c.categoria='fora_otb')
 and (p_codigos is null or p.produto_cod=any(p_codigos))
), vendas as (
 select a.produto_cod,sum(a.qtde_90d) qtd,sum(a.venda_90d) venda,sum(a.custo_90d) custo
 from abc_fonte a join catalogo c using(produto_cod)
 where (p_filial='REDE' or a.loja=case p_filial when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande' when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim' when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end)
 group by a.produto_cod having sum(a.qtde_90d)>0
), estoque as materialized (
 select e.produto_cod,case when count(*) filter(where e.qtde is null)>0 then null else sum(e.qtde) end qtd
 from painel.estoque e join vendas v using(produto_cod) where p_filial='REDE' or e.filial=p_filial group by e.produto_cod
), pedidos as materialized (
 select o.produto_codigo,sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado') not in ('Segurar','Cancelar')) pendente,
 sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado')='Segurar') segurado
 from painel.alex_pedidos_em_aberto o join vendas v on v.produto_cod=o.produto_codigo
 left join public.compras_pedido_decisoes d on d.loja=o.loja and d.pedido=o.pedido and d.produto_codigo=o.produto_codigo
 where (p_filial='REDE' or o.filial_nf=p_filial) and o.quantidade_pendente>0 group by o.produto_codigo
), internos as materialized (
 select x.produto_codigo,sum(case when p_filial='REDE' or i.filial=p_filial then x.quantidade
 when i.filial='REDE' and jsonb_typeof(x.rateio_filiais)='array' and jsonb_array_length(x.rateio_filiais)=6 then
 case when (x.rateio_filiais->>(array_position(array['BDS','CG','RIO','CX','PG','AN']::text[],p_filial)-1)) ~ '^[0-9]+$' then (x.rateio_filiais->>(array_position(array['BDS','CG','RIO','CX','PG','AN']::text[],p_filial)-1))::numeric else 0 end else 0 end) qtd
 from painel.gestao_pedido_interno i join public.compras_cotacao_rascunhos q on q.id=i.cotacao_id
 cross join lateral jsonb_to_recordset(q.itens) x(produto_codigo text,quantidade numeric,rateio_filiais jsonb)
 join vendas v on v.produto_cod=x.produto_codigo
 where exists(select 1 from painel.gestao_pedido_revisoes r where r.id=i.revisao_id and r.estado='AGUARDANDO_VERBA' and r.id=(select max(r2.id) from painel.gestao_pedido_revisoes r2 where r2.cotacao_id=i.cotacao_id))
 and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=i.cotacao_id)
 and (p_filial='REDE' or i.filial in (p_filial,'REDE'))
 group by x.produto_codigo
), ultima_compra as (
 select c.produto_cod,max(c.data) dia from painel.compras c join vendas v using(produto_cod) where c.tipo='cpa' and c.dev=false and c.operacao='COMPRA DE MERCADORIA' group by c.produto_cod
), custos as materialized (
 select c.produto_cod,sum(c.valor)/nullif(sum(c.qtde),0) ultimo_custo from painel.compras c join ultima_compra u on u.produto_cod=c.produto_cod and u.dia=c.data
 where c.tipo='cpa' and c.dev=false and c.operacao='COMPRA DE MERCADORIA' group by c.produto_cod
), local_estoque as (
 select e.produto_cod,e.filial,case when count(*) filter(where e.qtde is null)>0 then null else sum(e.qtde) end qtd from painel.estoque e join vendas v using(produto_cod) group by 1,2
), local_abc as (
 select a.produto_cod,f.codigo filial,sum(a.qtde_90d) qtd from abc_fonte a join vendas v using(produto_cod) join filiais f on f.nome=a.loja group by 1,2
), local_pedidos as (
 select o.produto_codigo,o.filial_nf filial,sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado') not in ('Segurar','Cancelar')) pendente,sum(o.quantidade_pendente) filter(where coalesce(d.decisao,o.decisao,'Aprovado')='Segurar') segurado
 from painel.alex_pedidos_em_aberto o join vendas v on v.produto_cod=o.produto_codigo left join public.compras_pedido_decisoes d on d.loja=o.loja and d.pedido=o.pedido and d.produto_codigo=o.produto_codigo where o.quantidade_pendente>0 group by 1,2
), local_internos as (
 select x.produto_codigo,f.codigo filial,
 case when count(*) filter(where i.filial='REDE' and (jsonb_typeof(x.rateio_filiais) is distinct from 'array' or (case when jsonb_typeof(x.rateio_filiais)='array' then jsonb_array_length(x.rateio_filiais)<>6 else true end) or coalesce(x.rateio_filiais->>f.ordem,'') !~ '^[0-9]+$'))>0 then null
 else sum(case when i.filial=f.codigo then x.quantidade when i.filial='REDE' and coalesce(x.rateio_filiais->>f.ordem,'') ~ '^[0-9]+$' then (x.rateio_filiais->>f.ordem)::numeric else 0 end) end qtd
 from painel.gestao_pedido_interno i join public.compras_cotacao_rascunhos q on q.id=i.cotacao_id cross join lateral jsonb_to_recordset(q.itens) x(produto_codigo text,quantidade numeric,rateio_filiais jsonb) join vendas v on v.produto_cod=x.produto_codigo join filiais f on i.filial in (f.codigo,'REDE')
 where exists(select 1 from painel.gestao_pedido_revisoes r where r.id=i.revisao_id and r.estado='AGUARDANDO_VERBA' and r.id=(select max(r2.id) from painel.gestao_pedido_revisoes r2 where r2.cotacao_id=i.cotacao_id)) and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=i.cotacao_id) group by 1,2
), local_fontes as materialized (
 select f.codigo,exists(select 1 from painel.estoque e where e.filial=f.codigo and (e.atualizado_em at time zone 'America/Campo_Grande')::date=p_data_base) and exists(select 1 from abc_fonte a where a.loja=f.nome) atual from filiais f
), local_detalhe as materialized (
 select v.produto_cod,jsonb_agg(jsonb_build_array(f.codigo,case when lf.atual then case when e.produto_cod is null then 0 else e.qtd end end,coalesce(o.pendente,0),coalesce(o.segurado,0),case when i.produto_codigo is null then 0 else i.qtd end,case when lf.atual then coalesce(a.qtd,0) end) order by f.ordem) filiais
 from vendas v cross join filiais f join local_fontes lf on lf.codigo=f.codigo left join local_estoque e on e.produto_cod=v.produto_cod and e.filial=f.codigo left join local_abc a on a.produto_cod=v.produto_cod and a.filial=f.codigo left join local_pedidos o on o.produto_codigo=v.produto_cod and o.filial=f.codigo left join local_internos i on i.produto_codigo=v.produto_cod and i.filial=f.codigo group by 1
), curva_margem as (
 select a.produto_cod,f.codigo filial,sum(a.venda_90d-a.custo_90d) margem
 from abc_fonte a join filiais f on f.nome=a.loja
 group by 1,2 having sum(a.qtde_90d)>0 and count(*) filter(where a.venda_90d is null or a.custo_90d is null)=0 and sum(a.venda_90d-a.custo_90d)>0
), curva_acum as (
 select m.*,sum(margem) over(partition by filial) total,
 sum(margem) over(partition by filial order by margem desc range between unbounded preceding and current row) acumulado
 from curva_margem m
), curvas_locais as materialized (
 select a.produto_cod,jsonb_object_agg(a.filial,case when a.acumulado/nullif(a.total,0)<=0.8 then 'A' when a.acumulado/nullif(a.total,0)<=0.95 then 'B' else 'C' end) curvas
 from curva_acum a join vendas v using(produto_cod) group by 1
), itens as (
 select c.*,case when e.produto_cod is null then 0 else e.qtd end estoque_qtde,coalesce(o.pendente,0) pedido_pendente_qtde,
 coalesce(o.segurado,0) pedido_segurado,coalesce(i.qtd,0) pedido_interno,
 ld.filiais detalhe_filiais,coalesce(cl.curvas,'{}'::jsonb) curvas_filiais,v.qtd venda_qtde_90d,v.venda venda_valor_90d,v.custo cmv_90d,k.ultimo_custo,v.venda/nullif(v.qtd,0) preco_venda_medio
 from catalogo c join vendas v using(produto_cod) join local_detalhe ld using(produto_cod) left join curvas_locais cl using(produto_cod) left join estoque e using(produto_cod) left join pedidos o on o.produto_codigo=c.produto_cod
 left join internos i on i.produto_codigo=c.produto_cod left join custos k using(produto_cod)
), foto as (
 select count(distinct filial) filiais,max(atualizado_em) atualizado from painel.estoque where (p_filial='REDE' or filial=p_filial) and (atualizado_em at time zone 'America/Campo_Grande')::date=p_data_base
), cobertura as (
 select count(distinct loja) lojas from abc_fonte where (p_filial='REDE' or loja=case p_filial when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande' when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim' when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end)
)
select jsonb_build_object('base',p_data_base,'filial',p_filial,'estoque_atualizado',foto.atualizado,'estoque_filiais',foto.filiais,'abc_filiais',cobertura.lojas,'pedidos_atualizado',(select max(ultima_atualizacao) from painel.alex_pedidos_em_aberto_estado),'pedidos_base',(select max((ultima_atualizacao at time zone 'America/Campo_Grande')::date) from painel.alex_pedidos_em_aberto_estado),
 'itens',coalesce((select jsonb_agg((to_jsonb(itens)-'venda_valor_90d'-'cmv_90d'-'preco_venda_medio'-'detalhe_filiais'-'curvas_filiais') || jsonb_build_object('detalhe_filiais',case when cardinality(permitidas)=6 then detalhe_filiais else null end,'curvas_filiais',case when cardinality(permitidas)=6 then curvas_filiais else null end,'abc_operacional',curvas_filiais->>p_filial) order by produto_cod) from itens),'[]'::jsonb)) into dados from foto cross join cobertura;
 with pos as (with cadastro as (
    select p.produto_cod, p.grupo_subgrupo,
           case when c.categoria = 'fora_otb' then -1
                when c.categoria = 'linha' then c.linha
                when p.linha in (1,2,3,4) then p.linha
                else 0 end as linha
    from painel.produtos p
    left join public.otb_classificacao_complementar_produto c on c.produto_cod = p.produto_cod
  ),
  estoques as (
    select c.linha, c.grupo_subgrupo,
           case when count(*) filter (where e.valor is null) > 0 then null::numeric
                else sum(e.valor) end as estoque_custo,
           count(distinct e.produto_cod) as sku_count
    from painel.estoque e
    join cadastro c on c.produto_cod = e.produto_cod
    group by c.linha, c.grupo_subgrupo
  ),
  vendas_sku as materialized (
    select v.produto_cod, sum(v.custo_medio) as custo,
           bool_or(v.custo_medio is null) as custo_incompleto
    from painel.vendas v
    where v.visao = 'saida'
      and v.data >= p_data_base - 90 and v.data < p_data_base
    group by v.produto_cod
  ),
  vendas_90d as (
    select coalesce(c.linha, 0) as linha,
           coalesce(c.grupo_subgrupo, 'SEM CADASTRO') as grupo_subgrupo,
           case when bool_or(v.custo_incompleto) then null::numeric
                else sum(v.custo) end as cmv_90d
    from vendas_sku v
    left join cadastro c on c.produto_cod = v.produto_cod
    group by coalesce(c.linha, 0), coalesce(c.grupo_subgrupo, 'SEM CADASTRO')
  ),
  foto as (select max(e.atualizado_em) as atualizacao from painel.estoque e)
  select coalesce(e.linha, v.linha) as linha,
         coalesce(e.grupo_subgrupo, v.grupo_subgrupo) as grupo_subgrupo,
         case when e.grupo_subgrupo is null then 0::numeric else e.estoque_custo end as estoque_custo,
         case when v.grupo_subgrupo is null then 0::numeric else v.cmv_90d end as cmv_90d,
         coalesce(e.sku_count, 0)::bigint as sku_count,
         f.atualizacao as ultima_atualizacao
  from estoques e
  full join vendas_90d v on v.linha = e.linha and v.grupo_subgrupo = e.grupo_subgrupo
  cross join foto f
  order by coalesce(e.linha, v.linha), coalesce(e.grupo_subgrupo, v.grupo_subgrupo)), abc as (with custo_proprio as (
    select c.dimensao as produto_cod, c.valor as custo_extra_unidade
    from public.compras_dashboard_config_237 c
    where c.grupo = 'producao_referencia'
      and c.codigo = 'producao_custo_extra_un_' || c.dimensao
      and c.competencia is null
      and c.versao = '2.3.7'
      and c.situacao in ('referencia','homologado')
      and c.origem_aba = 'Produção Própria'
      and c.valor >= 0
  ), fonte as (
    select a.produto_cod, a.grupo_subgrupo, a.loja,a.qtde_90d,a.venda_90d,
      a.custo_90d,a.qtde_base_aa,a.qtde_prox_aa,a.venda_prox_aa,
      a.custo_prox_aa,a.data_fim
    from painel.mv_abc_janelas a
    where left(a.grupo_subgrupo,2) in ('1.','2.','3.','4.')
      and a.data_fim <= p_data_base
  ), por_sku as (
    select f.produto_cod,f.grupo_subgrupo,
      sum(f.qtde_90d) as d,
      sum(f.venda_90d) as e,
      sum(f.custo_90d) as custo,
      sum(f.qtde_prox_aa) filter (where f.loja<>'Anastácio') as h,
      sum(f.qtde_90d) filter (where f.loja='Anastácio') as i,
      sum(f.venda_prox_aa) as vda_prox,
      sum(f.custo_prox_aa) as custo_prox,
      sum(f.qtde_prox_aa) as qtd_prox,
      sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_90,
      sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_base,
      max(f.data_fim) as fim
    from fonte f group by f.produto_cod,f.grupo_subgrupo
  ), por_subgrupo as (
    select f.grupo_subgrupo,
      sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde'))
      /nullif(sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')),0) as crescimento
    from fonte f group by f.grupo_subgrupo
  ), entradas as (
    select s.*,coalesce(c.custo_extra_unidade,0) as custo_extra,
      case when p.descricao ilike '%SO SAL%' and s.grupo_subgrupo like '1.%'
        and c.produto_cod is null then 1 else 0 end as sem_custo_proprio,
      greatest(0,least(4,coalesce(s.comp_90/nullif(s.comp_base,0),g.crescimento,1))) as m
    from por_sku s
    left join por_subgrupo g using (grupo_subgrupo)
    left join custo_proprio c on c.produto_cod=s.produto_cod
    left join painel.produtos p on p.produto_cod=s.produto_cod
  ), projecao as (
    select x.produto_cod,x.grupo_subgrupo,x.fim,x.sem_custo_proprio,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0)) as qty_prev,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0))*
        (case when x.d>0 then x.e/x.d else coalesce(x.vda_prox/nullif(x.qtd_prox,0),0) end) as vendas,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0))*
        (case when x.d>0 then (x.e-x.custo-x.d*x.custo_extra)/x.d
          else coalesce((x.vda_prox-x.custo_prox)/nullif(x.qtd_prox,0),0)-x.custo_extra end) as margem
    from entradas x
  ), abc as (
    select p.*,
      case when p.margem>0 and p.grupo_subgrupo<>'1.LINHA NUTRIÇÃO / MATERIA PRIMA'
        then sum(case when p.margem>0 and p.grupo_subgrupo<>'1.LINHA NUTRIÇÃO / MATERIA PRIMA'
          then p.margem else 0 end)
          over (order by p.margem desc range between unbounded preceding and current row)
        else null end as acum_margem,
      sum(case when p.margem>0 and p.grupo_subgrupo<>'1.LINHA NUTRIÇÃO / MATERIA PRIMA'
        then p.margem else 0 end) over () as total_margem
    from projecao p
  )
  select substring(a.grupo_subgrupo,1,1)::integer as linha,
    a.grupo_subgrupo::text,sum(a.vendas)::numeric as venda_projetada_90d,
    sum(a.vendas-a.margem)::numeric as cmv_projetado_90d,
    coalesce(sum(a.vendas) filter (where a.acum_margem/nullif(a.total_margem,0)<=0.8),0)::numeric as venda_curva_a_90d,
    count(*)::bigint as skus,max(a.fim)::date as data_fim,
    sum(a.sem_custo_proprio)::bigint as custos_producao_pendentes
  from abc a
  group by a.grupo_subgrupo
  order by 1,2), carteira as (WITH periods AS (
  SELECT (date_trunc('month',p_data_base)+interval '1 month')::date m1,
         (date_trunc('month',p_data_base)+interval '2 months')::date m2,
         (date_trunc('month',p_data_base)+interval '3 months')::date m3,
         (date_trunc('month',p_data_base)+interval '4 months')::date m4
 ),
 cat_code AS (
  SELECT btrim(produto_cod) k,
    CASE WHEN count(DISTINCT nullif(btrim(grupo_subgrupo),''))=1
      THEN min(nullif(btrim(grupo_subgrupo),'')) END grupo
  FROM painel.produtos GROUP BY 1
 ),
 cat_desc AS (
  SELECT lower(btrim(descricao)) k,
    CASE WHEN count(DISTINCT nullif(btrim(grupo_subgrupo),''))=1
      THEN min(nullif(btrim(grupo_subgrupo),'')) END grupo
  FROM painel.produtos GROUP BY 1
 ),
 orders AS (
  SELECT a.produto_codigo,a.descricao,a.data_pedido,a.calculado_em,
         greatest(0,coalesce(a.valor_total,0)) total,
         greatest(0,coalesce(a.valor_pendente,0)) pendente,
         coalesce(nullif(btrim(mc.grupo_subgrupo_manual),''),
           nullif(btrim(a.grupo_subgrupo),''),cc.grupo,cd.grupo,z.subgrupo,po.subgrupo,um.subgrupo) grupo
  FROM painel.alex_pedidos_em_aberto a
  LEFT JOIN public.compras_pedido_decisoes d
    ON d.loja=a.loja AND d.pedido=a.pedido AND d.produto_codigo=a.produto_codigo
  LEFT JOIN public.compras_pedido_classificacao mc
    ON mc.loja=a.loja AND mc.pedido=a.pedido AND mc.produto_codigo=a.produto_codigo
  LEFT JOIN cat_code cc ON cc.k=btrim(a.produto_codigo)
  LEFT JOIN cat_desc cd ON cd.k=lower(btrim(a.descricao))
  LEFT JOIN public.otb_cadastro_zacarini238_despesas z ON z.produto_codigo=btrim(a.produto_codigo)
  LEFT JOIN public.otb_cadastro_zacarini238_manual_por_sku um ON um.produto_codigo=btrim(a.produto_codigo)
  LEFT JOIN public.otb_zacarini238_manual_por_pedido po
    ON po.loja=a.loja AND po.pedido=a.pedido AND po.produto_codigo=btrim(a.produto_codigo)
    AND po.fornecedor_codigo=a.fornecedor_codigo
  WHERE lower(btrim(coalesce(nullif(d.decisao,''),a.decisao,'Aprovado')))
        NOT IN ('segurar','cancelar')
 ),
 sums AS (
  SELECT o.grupo,count(*) itens,round(sum(o.pendente),2) pendente,
    coalesce(round(sum(o.pendente) FILTER(WHERE o.data_pedido<p.m1),2),0) prior,
    coalesce(round(sum(o.total) FILTER(WHERE o.data_pedido>=p.m1 AND o.data_pedido<p.m2),2),0) r1,
    coalesce(round(sum(o.total) FILTER(WHERE o.data_pedido>=p.m2 AND o.data_pedido<p.m3),2),0) r2,
    coalesce(round(sum(o.total) FILTER(WHERE o.data_pedido>=p.m3 AND o.data_pedido<p.m4),2),0) r3
  FROM orders o CROSS JOIN periods p GROUP BY o.grupo
 )
select grupo,pendente from sums where grupo is not null), nomes as (select linha,grupo_subgrupo from pos where linha between 1 and 4 union select linha,grupo_subgrupo from abc where linha between 1 and 4),
 aliases as (select distinct grupo_subgrupo nome,upper(regexp_replace(trim(k),'[[:space:]]+',' ','g')) chave from nomes cross join lateral (values(grupo_subgrupo),(regexp_replace(grupo_subgrupo,'[ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿ]',' ','g'))) a(k)),
 candidatos as (select c.grupo,c.pendente,coalesce((select min(n.grupo_subgrupo) from nomes n where n.grupo_subgrupo=c.grupo),(select min(a.nome) from aliases a where a.chave in(upper(regexp_replace(trim(c.grupo),'[[:space:]]+',' ','g')),upper(regexp_replace(trim(regexp_replace(c.grupo,'[ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿ]',' ','g')),'[[:space:]]+',' ','g'))) having count(distinct a.nome)=1)) nome from carteira c),
 pendencias as (select distinct on(nome) nome,pendente from candidatos order by nome,grupo)
 select coalesce(jsonb_agg(jsonb_build_object('grupo',n.grupo_subgrupo,'linha',n.linha,'observado',case when coalesce(p.estoque_custo,0)>=0 and a.cmv_projetado_90d>0 then (coalesce(p.estoque_custo,0)+coalesce(c.pendente,0))*90/a.cmv_projetado_90d end,'sem_giro',coalesce(a.custos_producao_pendentes=0 and a.venda_projetada_90d=0 and a.cmv_projetado_90d=0,false))), '[]'::jsonb) into metas
 from nomes n left join pos p using(linha,grupo_subgrupo) left join abc a using(linha,grupo_subgrupo) left join pendencias c on c.nome=n.grupo_subgrupo
 where exists (select 1 from painel.produtos p where p.produto_cod=p_codigo and p.grupo_subgrupo=n.grupo_subgrupo and p.linha=n.linha);
 return dados||jsonb_build_object('metas_operacionais',metas);
end $function$;
revoke all on function public.compras_reposicao_operacional(text,date,text) from public,anon;
grant execute on function public.compras_reposicao_operacional(text,date,text) to authenticated;

CREATE OR REPLACE FUNCTION public.compras_indicadores_item(p_filial text, p_codigo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET statement_timeout TO '6s'
AS $function$
declare u uuid:=auth.uid(); v_base date:=(now() at time zone 'America/Campo_Grande')::date;
 v_inicio date:=date_trunc('month',v_base)::date; v_janela integer; result jsonb;
begin
 if u is null or not exists(select 1 from auth.users a where a.id=u and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())) then
  raise exception 'Filial não autorizada' using errcode='42501';
 end if;
 if p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN','CASSILANDIA') or
    (erp.master_ativo() is not true and (p_filial=any(public.compras_minhas_filiais())) is not true) then
  raise exception 'Filial não autorizada' using errcode='42501';
 end if;
 if p_codigo is null or length(btrim(p_codigo)) not between 1 and 60 then raise exception 'Produto inválido' using errcode='22023'; end if;
 if p_filial='CASSILANDIA' then
   return jsonb_build_object('codigo',p_codigo,'filial',p_filial,'curvas','{}'::jsonb,'dde',null,'giro',null,'margens','[]'::jsonb);
 end if;
 select coalesce((select c.valor::integer from painel.config c where c.chave='abc_janela_dias'),90) into v_janela;
 with lojas as (
   select f.codigo,f.nome from (values ('BDS','Bandeirantes'),('CG','Campo Grande'),('RIO','Rio Verde'),
     ('CX','Coxim'),('PG','Pedro Gomes'),('AN','Anastácio')) f(codigo,nome)
   where p_filial='REDE' or f.codigo=p_filial
 ), abc as materialized (
   select f.codigo filial,a.produto_cod,sum(a.qtde_90d) qtd,
   case when count(*) filter(where a.venda_90d is null or a.custo_90d is null)=0 then sum(a.venda_90d-a.custo_90d) end margem
   from painel.mv_abc_janelas a join lojas f on f.nome=a.loja
   where a.data_fim=v_base-1 group by f.codigo,a.produto_cod
 ), rank_ as (
   select filial,produto_cod,sum(margem) over(partition by filial order by margem desc range between unbounded preceding and current row)
    / nullif(sum(margem) over(partition by filial),0) acumulado
   from abc where qtd>0 and margem>0
 ), curva as (
   select coalesce(jsonb_object_agg(filial,case when acumulado<=0.8 then 'A' when acumulado<=0.95 then 'B' else 'C' end),'{}'::jsonb) letras
   from rank_ where produto_cod=p_codigo
 ), giro as (
   select case when count(distinct filial)=(select count(*) from lojas)
    and count(*) filter(where produto_cod=p_codigo and qtd is null)=0
    then coalesce(sum(qtd) filter(where produto_cod=p_codigo),0) end qtd
   from abc
 ), estoque as (
   select case when count(distinct e.filial)=(select count(*) from lojas)
      and count(*) filter(where e.produto_cod=p_codigo and e.qtde is null)=0
     then sum(e.qtde) filter(where e.produto_cod=p_codigo) end qtd,
   max(e.atualizado_em) filter (where e.produto_cod=p_codigo) as atualizado
   from painel.estoque e join lojas f on f.codigo=e.filial
   where (e.atualizado_em at time zone 'America/Campo_Grande')::date=v_base
 ), produto_marca as (
   select nullif(upper(regexp_replace(btrim(p.marca),'[[:space:]]+',' ','g')),'') marca,p.grupo_subgrupo
   from painel.produtos p where p.produto_cod=p_codigo
 ), marca_pct as (
   select upper(regexp_replace(btrim(p.marca),'[[:space:]]+',' ','g')) marca,
     (sum(a.venda_90d)-sum(a.custo_90d))*100/nullif(sum(a.venda_90d),0) percentual,
     count(distinct a.produto_cod) itens
   from painel.mv_abc_janelas a join lojas f on f.nome=a.loja
   join painel.produtos p on p.produto_cod=a.produto_cod
   join produto_marca m on p.grupo_subgrupo=m.grupo_subgrupo
   where a.data_fim=v_base-1 and nullif(btrim(p.marca),'') is not null
     and (select count(distinct filial) from abc)=(select count(*) from lojas)
   group by 1
   having sum(a.venda_90d)>0
     and count(*) filter(where a.venda_90d is null or a.custo_90d is null or a.custo_90d<0)=0
 ), marca_pos as (
   select marca,round(percentual,2) percentual,dense_rank() over(order by percentual desc) posicao,itens
   from marca_pct
 ), ranking_marcas as (
   select jsonb_build_object('grupo',m.grupo_subgrupo,'total',(select count(*) from marca_pos),
    'atual',(select to_jsonb(r) from marca_pos r where r.marca=m.marca),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by r.posicao,r.marca) from (
      select * from marca_pos order by posicao,marca limit 5
    ) r),'[]'::jsonb)) dados
   from produto_marca m
 ), venda_mensal as (
   select date_trunc('month',v.data)::date mes,count(*) linhas,
     count(*) filter(where v.vda_bruta is null or v.custo_medio is null or v.custo_medio<0) incompletas,
     sum(v.vda_bruta) venda,sum(v.custo_medio) custo
   from painel.vendas v join lojas f on f.codigo=v.filial
   where v.produto_cod=p_codigo and v.visao='saida' and not v.dev
     and v.data>=(v_inicio-interval '6 months')::date and v.data<v_inicio
   group by 1
 ), mensal as (
   select jsonb_agg(jsonb_build_object('mes',m.dia::date,'percentual',
      case when v.linhas>0 and v.incompletas=0 and v.venda>0 then round((v.venda-v.custo)*100/v.venda,2) end,
      'situacao',case when v.linhas is null then 'sem_registros' when v.incompletas>0 or coalesce(v.venda,0)<=0 then 'indisponivel' else 'calculada' end)
      order by m.dia desc) margens
   from generate_series(v_inicio-interval '6 months',v_inicio-interval '1 month',interval '1 month') m(dia)
   left join venda_mensal v on v.mes=m.dia::date
 )
 select jsonb_build_object('codigo',p_codigo,'filial',p_filial,'curvas',curva.letras,
  'dde',case when estoque.qtd is not null and giro.qtd>0 and v_janela>0 then round(greatest(estoque.qtd,0)*v_janela/giro.qtd,1) end,
  'estoque',estoque.qtd,'estoque_atualizado_em',case when estoque.qtd is not null then estoque.atualizado end,
 'giro',giro.qtd,'janela',v_janela,'base',v_base-1,'margens',mensal.margens,'ranking_marcas',(select dados from ranking_marcas))
 into result from curva,giro,estoque,mensal;
 return result;
end $function$;

notify pgrst, 'reload schema';
commit;
