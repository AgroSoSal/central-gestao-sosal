begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_alterar_pendente(bigint,bigint,text,jsonb,text)'))) is distinct from '3d8c5e20544aebbab6a418d0371a46c0' then
  raise exception 'A edição de pedidos pendentes mudou';
 end if;
end $guard$;
CREATE OR REPLACE FUNCTION public.compras_comprador_alterar_pendente(p_id bigint, p_revisao bigint, p_acao text, p_itens jsonb, p_observacao text, p_cabecalho jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
declare
 u uuid:=auth.uid(); q public.compras_cotacao_rascunhos%rowtype;
 current_rev bigint; current_state text; new_rev bigint;
 v_itens jsonb; v_total numeric; v_validas integer; v_header jsonb; v_fornecedor text; v_entrega date; v_purpose text; v_frete text; v_condicao text; v_comprador text;
begin
 if u is null or p_id is null or p_revisao is null or p_acao is null or p_acao<>'EDITAR' then
  raise exception 'Solicitação inválida' using errcode='22023';
 end if;
 -- Mesmo bloqueio de linha usado na aprovação do Master.
 select * into q from public.compras_cotacao_rascunhos
 where id=p_id and criado_por=u and tipo_pedido='Mercadoria' and (filial=any(public.compras_minhas_filiais()) or (filial='REDE' and cardinality(public.compras_minhas_filiais())=6)) for update;
 if not found then raise exception 'Pedido não autorizado' using errcode='42501'; end if;
 select id,estado into current_rev,current_state from painel.gestao_pedido_revisoes where cotacao_id=p_id order by id desc limit 1;
 if current_rev is distinct from p_revisao or current_state is distinct from 'EM_REVISAO'
    or exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id)
    or exists(select 1 from painel.gestao_pedido_interno where cotacao_id=p_id)
    or exists(select 1 from painel.gestao_pedido_reserva_financeira f where f.cotacao_id=p_id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=f.id))
 then raise exception 'Pedido já alterado ou fora da revisão' using errcode='40001'; end if;


 if jsonb_typeof(p_itens) is distinct from 'array' or octet_length(p_itens::text)>16000 or length(coalesce(p_observacao,''))>500
    or jsonb_typeof(p_cabecalho) is distinct from 'object' or octet_length(p_cabecalho::text)>7000
 then raise exception 'Confira os dados comerciais, os itens e as observações.' using errcode='22023'; end if;
 if (p_cabecalho - array['fornecedor_codigo','vendedor_fornecedor','finalidade','centro_custo','venda_casada','condicao_pagamento','frete','transportadora','chegada_prevista','informacoes_fiscais','custos_informados_centavos','parcelas','primeira','intervalo'])<>'{}'::jsonb
    or jsonb_typeof(p_cabecalho->'venda_casada') is distinct from 'boolean'
    or length(coalesce(p_cabecalho->>'transportadora',''))>150 or length(coalesce(p_cabecalho->>'informacoes_fiscais',''))>2000
    or (p_cabecalho->>'chegada_prevista') is null or (p_cabecalho->>'chegada_prevista') !~ '^\d{4}-\d{2}-\d{2}$'
    or coalesce(p_cabecalho->>'parcelas','') !~ '^[0-9]{1,2}$'
    or coalesce(p_cabecalho->>'primeira','') !~ '^[0-9]{0,4}$'
    or coalesce(p_cabecalho->>'intervalo','') !~ '^[0-9]{0,4}$'
 then raise exception 'Confira a finalidade, o pagamento, o frete ou a entrega.' using errcode='22023'; end if;
 v_frete:=p_cabecalho->>'frete';
 v_condicao:=btrim(p_cabecalho->>'condicao_pagamento');
 v_entrega:=(p_cabecalho->>'chegada_prevista')::date;
 v_purpose:=p_cabecalho->>'finalidade';
 v_comprador:=q.itens#>>'{0,comprador}';
 if v_frete is null or v_frete not in ('CIF','FOB') or coalesce(length(v_condicao),0) not between 1 and 120
    or v_purpose is null or v_purpose not in ('Estoque','Equalização de custo','VPC - Verba de publicidade','Despesa','Despesas','Misto','Acerto de campanha')
    or v_entrega<(q.criado_em at time zone 'America/Campo_Grande')::date or v_entrega>current_date+365
 then raise exception 'Confira a finalidade, o pagamento, o frete ou a entrega.' using errcode='22023'; end if;
 select s.nome into v_fornecedor from painel.compras_catalogo_fornecedores_rede(q.filial) s
  where s.codigo=btrim(p_cabecalho->>'fornecedor_codigo');
 if v_fornecedor is null then raise exception 'Escolha o fornecedor no catálogo desta filial.' using errcode='22023'; end if;
 if jsonb_array_length(p_itens) not between 1 and 40 or exists(
  select 1 from jsonb_array_elements(p_itens) i where jsonb_typeof(i) is distinct from 'object'
   or (i - array['codigo','quantidade','preco','desconto'])<>'{}'::jsonb
   or jsonb_typeof(i->'codigo') is distinct from 'string' or (i->>'codigo') !~ '^[-A-Za-z0-9._]{1,60}$'
   or jsonb_typeof(i->'quantidade') is distinct from 'number'
   or jsonb_typeof(i->'preco') is distinct from 'number'
   or jsonb_typeof(i->'desconto') is distinct from 'number'
 ) then raise exception 'Confira os códigos e as quantidades do pedido.' using errcode='22023'; end if;
 if q.filial='REDE' and (
   jsonb_array_length(p_itens)<>jsonb_array_length(q.itens)
   or exists(select 1 from jsonb_array_elements(p_itens) n where not exists(
     select 1 from jsonb_array_elements(q.itens) a
     where a->>'produto_codigo'=n->>'codigo' and (a->>'quantidade')::numeric=(n->>'quantidade')::numeric))
 ) then raise exception 'Os itens e as quantidades da Rede são fixos para preservar o rateio.' using errcode='22023'; end if;

 with antigos as (select i->>'produto_codigo' codigo,i from jsonb_array_elements(q.itens) i),
 entrada as (select e.i->>'codigo' codigo,(e.i->>'quantidade')::numeric qtd,(e.i->>'preco')::numeric preco,(e.i->>'desconto')::numeric desconto,e.ord
  from jsonb_array_elements(p_itens) with ordinality e(i,ord)),
 linhas as (
  select x.*,a.i old_item,
    coalesce(p.descricao,d.descricao,a.i->>'descricao') descricao,
    coalesce(p.marca,a.i->>'marca') marca,
    (d.codigo is not null or p.grupo_subgrupo in ('SERVIÇOS','MATERIAIS DE DESPESA')) despesa
  from entrada x
  left join antigos a using(codigo)
  left join painel.produtos p on p.produto_cod=x.codigo
  left join public.compras_despesa_catalogo_237 d on d.codigo::text=x.codigo and d.tipo in ('SERV','MAT') and p.produto_cod is null
  where (a.i is not null or p.linha between 1 and 4 or d.codigo is not null or p.grupo_subgrupo in ('SERVIÇOS','MATERIAIS DE DESPESA'))
    and x.qtd between 1 and 100000000 and trunc(x.qtd)=x.qtd
    and x.preco between 0.0001 and 100000000 and x.desconto>=0 and x.desconto<100
 ), itens as (
  select codigo,ord,despesa,
   (coalesce(old_item,'{}'::jsonb)-'cabecalho_web')||jsonb_build_object(
    'produto_codigo',codigo,'descricao',left(descricao,180),'marca',left(marca,100),
    'quantidade',qtd,'custo_unitario',preco,'desconto_percentual',desconto,'fornecedor',v_fornecedor,'comprador',v_comprador,
    'condicao_pagamento',v_condicao,'frete',v_frete,'prazo_entrega_dias',greatest(v_entrega-current_date,0),
    'chegada_prevista',v_entrega,'rateio_filiais',old_item->'rateio_filiais') novo,
   round(qtd*preco*(1-desconto/100),2) subtotal from linhas
 )
 select jsonb_agg(novo order by ord),sum(subtotal),count(distinct codigo) into v_itens,v_total,v_validas from itens;
 if v_validas<>jsonb_array_length(p_itens) or jsonb_array_length(v_itens)<>v_validas or v_total is null or v_total<=0 or v_total>100000000000
 then raise exception 'Confira se os produtos estão cadastrados, sem duplicidade, com quantidade e preço válidos.' using errcode='22023'; end if;
 if exists(
   select 1 from jsonb_array_elements(v_itens) i
    left join painel.produtos p on p.produto_cod=i->>'produto_codigo'
    where p.grupo_subgrupo in ('SERVIÇOS','MATERIAIS DE DESPESA')
     or exists(select 1 from public.compras_despesa_catalogo_237 d where d.codigo::text=i->>'produto_codigo' and d.tipo in ('SERV','MAT') and p.produto_cod is null)
 ) and nullif(btrim(p_cabecalho->>'centro_custo'),'') is null then
  raise exception 'Informe o centro de custo dos itens de despesa.' using errcode='22023';
 end if;

 v_header:=coalesce(q.itens#>'{0,cabecalho_web}','{}'::jsonb)
  || (p_cabecalho-array['frete','condicao_pagamento','chegada_prevista','centro_custo'])
  || jsonb_build_object('condicao_digitada',v_condicao,'data_entrega_digitada',v_entrega);
 v_header:=v_header-'centro_custo';
 if nullif(btrim(p_cabecalho->>'centro_custo'),'') is not null then
  v_header:=v_header||jsonb_build_object('centro_custo',btrim(p_cabecalho->>'centro_custo'));
 end if;
 v_itens:=jsonb_set(v_itens,'{0,cabecalho_web}',v_header,true);
 if painel.compras_vendedor_fornecedor_valido(v_itens) is not true then
  raise exception 'Informe o vendedor do fornecedor.' using errcode='22023';
 end if;
 if painel.compras_dados_despesa_validos(v_itens) is not true then
  raise exception 'Confira o centro de custo e a finalidade do pedido.' using errcode='22023';
 end if;
 if painel.compras_custos_informados_validos(v_itens) is not true then
  raise exception 'Confira os valores de impostos e frete.' using errcode='22023';
 end if;
 update public.compras_cotacao_rascunhos set itens=v_itens,total=v_total,observacao=nullif(btrim(p_observacao),'') where id=p_id;
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por)
 values(p_id,'EM_REVISAO','Dados comerciais atualizados pelo comprador antes da decisão do Master',u) returning id into new_rev;
 insert into painel.compras_pedidos_edicoes(revisao_id,cotacao_id,editor,itens_anteriores,total_anterior,observacao_anterior)
 values(new_rev,p_id,u,q.itens,q.total,q.observacao);
 return new_rev;
end;
$function$;

revoke all on function public.compras_comprador_alterar_pendente(bigint,bigint,text,jsonb,text,jsonb) from public,anon;
grant execute on function public.compras_comprador_alterar_pendente(bigint,bigint,text,jsonb,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
