begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.fn_compras_historico_item_web(text,text)'))) is distinct from '060430d12c8d46bceddeb612abcf0fa8' then raise exception 'Base mudou: fn_compras_historico_item_web(text,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'))) is distinct from '96d2ec87364aee78018b45c8cdfc56af' then raise exception 'Base mudou: compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_historico(text,text)'))) is distinct from '928c2d5943b668d9479b2c33d599b29e' then raise exception 'Base mudou: compras_comprador_historico(text,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_pedido_web_ficha(bigint)'))) is distinct from 'fe4abdf02244ddce8b4ea7bf5ea416a0' then raise exception 'Base mudou: compras_pedido_web_ficha(bigint)'; end if;
end $guard$;

create function painel.compras_ultima_compra_rede(p_codigo text,p_hoje date)
returns table(data_compra date,custo_unitario numeric)
language sql stable set search_path to 'pg_catalog' as $ref$
 with lojas as (select unnest(array['AN','BDS','CG','CX','PG','RIO','CASSILANDIA']) filial),
 ultimas as (
   select f.filial,d.data from lojas f cross join lateral (
    select c.data from painel.compras c where c.tipo='cpa' and c.filial=f.filial and c.produto_cod=p_codigo
      and c.data<=p_hoje and not c.dev and c.operacao='COMPRA DE MERCADORIA' and c.qtde>0 and c.valor>0
    order by c.data desc limit 1
   ) d
 ), dia as (select max(data) data from ultimas), valores as (
   select x.data,k.valor,k.qtde from ultimas f join dia x on x.data=f.data
   cross join lateral (
    select sum(c.valor) valor,sum(c.qtde) qtde from painel.compras c where c.tipo='cpa'
     and c.filial=f.filial and c.produto_cod=p_codigo and c.data=f.data
     and not c.dev and c.operacao='COMPRA DE MERCADORIA' and c.qtde>0 and c.valor>0
   ) k
 )
 select max(v.data),round(sum(v.valor)/nullif(sum(v.qtde),0),4) from valores v
$ref$;
revoke all on function painel.compras_ultima_compra_rede(text,date) from public,anon,authenticated;

create function public.compras_ultimas_compras_rede(p_filial text,p_codigos text[])
returns table(produto_codigo text,data_compra date,custo_unitario numeric)
language plpgsql stable security definer set search_path to 'pg_catalog' set statement_timeout to '5s' as $ref$
declare hoje date:=(now() at time zone 'America/Campo_Grande')::date;
begin
 if auth.uid() is null or p_filial is null or p_filial not in ('REDE','AN','BDS','CG','CX','PG','RIO','CASSILANDIA') or
   (erp.master_ativo() is not true and (p_filial=any(public.compras_minhas_filiais())) is not true) then
  raise exception 'Acesso restrito' using errcode='42501';
 end if;
 if p_codigos is null or cardinality(p_codigos) not between 1 and 40 or exists(
  select 1 from unnest(p_codigos) c(code) where c.code is null or c.code !~ '^[0-9A-Za-z._-]{1,60}$'
 ) then raise exception 'Produtos inválidos' using errcode='22023'; end if;
 return query
 select c.code,r.data_compra,r.custo_unitario from (select distinct code from unnest(p_codigos) c(code)) c
 cross join lateral painel.compras_ultima_compra_rede(c.code,hoje) r;
end $ref$;
revoke all on function public.compras_ultimas_compras_rede(text,text[]) from public,anon;
grant execute on function public.compras_ultimas_compras_rede(text,text[]) to authenticated;

CREATE OR REPLACE FUNCTION public.fn_compras_historico_item_web(p_filial text, p_codigo text)
 RETURNS TABLE(vendas_30d numeric, ultima_data date, ultimo_custo numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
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
    select n.data_compra as dia,n.custo_unitario as custo from painel.compras_ultima_compra_rede(p_codigo,hoje) n
  )
  select vendas.qtde, ultima.dia, ultima.custo from vendas left join ultima on true;
end $function$;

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
 where (p_filial<>'REDE' or p.grupo_subgrupo is null or p.grupo_subgrupo not in ('SERVIÇOS','MATERIAIS DE DESPESA')) and coalesce(e.desconto,0) between 0 and 100 and (e.cabecalho_web is null or (jsonb_typeof(e.cabecalho_web)='object' and (e.cabecalho_web - array['data_pedido','finalidade','fornecedor_codigo','transportadora','endereco_entrega','informacoes_fiscais','custos_informados_centavos','parcelas','primeira','intervalo','condicao_digitada','data_entrega_digitada','centro_custo','venda_casada'])='{}'::jsonb)) and (e.unidade_medida is null or (jsonb_typeof(e.unidade_medida)='string' and (e.unidade_medida#>>'{}') ~ '^[A-Z0-9²³ ./-]{1,12}$' and btrim(e.unidade_medida#>>'{}') = (e.unidade_medida#>>'{}'))) and e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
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

CREATE OR REPLACE FUNCTION public.compras_comprador_historico(p_filial text, p_codigo text)
 RETURNS TABLE(vendas_30d numeric, ultima_data date, ultimo_custo numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare hoje date := (now() at time zone 'America/Campo_Grande')::date;
begin
  if (p_filial = any(public.compras_minhas_filiais())) is not true then
    raise exception 'Filial não autorizada' using errcode='42501';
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
    select n.data_compra as dia,n.custo_unitario as custo from painel.compras_ultima_compra_rede(p_codigo,hoje) n
  )
  select vendas.qtde, ultima.dia, ultima.custo from vendas left join ultima on true;
end $function$;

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
 if erp.master_ativo() is not true and not exists(select 1 from public.compras_pedidos_operacionais() v where v.cotacao_id=p_id and v.estado<>'RASCUNHO') then
  raise exception 'Pedido não disponível' using errcode='42501';
 end if;
 select jsonb_build_object(
   'protocolo',q.id,'numero',n.numero,'numero_siscom',l.pedido,'filial',q.filial,'registrado_em',q.criado_em,
   'png_liberado',coalesce(n.numero>0 and r.estado in ('AUTORIZADO_SISCOM','VINCULADO_SISCOM') and (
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
 where q.id=p_id and q.tipo_pedido='Mercadoria';
 if result is null then raise exception 'Pedido não disponível' using errcode='42501'; end if;
 return result;
end $function$;
commit;
