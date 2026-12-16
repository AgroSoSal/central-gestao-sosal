begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'))) is distinct from '099f90b36fb092cfd7806eac9cee8378' then raise exception 'Definição mudou: public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_rascunho_preparo(text,text,uuid,jsonb)'))) is distinct from '95c555875724ac9542238958915686f4' then raise exception 'Definição mudou: public.compras_rascunho_preparo(text,text,uuid,jsonb)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_pedido_web_ficha(bigint)'))) is distinct from 'd2731fe3c8129a44e49a7042d2955f1c' then raise exception 'Definição mudou: public.compras_pedido_web_ficha(bigint)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('painel.compras_dados_despesa_validos(jsonb)'))) is distinct from '0fdd4d70d2c2e5df59df7e177825b37e' then raise exception 'Definição mudou: painel.compras_dados_despesa_validos(jsonb)'; end if;
end $guard$;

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
   insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(cotacao,'EM_REVISAO','Pedido enviado pelo comprador para análise do Master',u);
 end if;
 return cotacao;
end; $function$;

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
 if coalesce(cardinality(dest),0) not between 1 and 6 or dest[1] is distinct from p_filial or not (dest <@ allowed)
  or array_position(dest,null) is not null or cardinality(dest)<>(select count(distinct a) from unnest(dest) a)
  or (cardinality(dest)>1 and dest && array['REDE','CASSILANDIA']) or jsonb_array_length(p_dados->'itens')>40 then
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
   'finalidade',head.h->>'finalidade','centro_custo',head.h->>'centro_custo','venda_casada',head.h->'venda_casada','vendedor_fornecedor',head.h->>'vendedor_fornecedor','observacoes',q.observacao,'fiscal',head.h->>'informacoes_fiscais',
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

CREATE OR REPLACE FUNCTION painel.compras_dados_despesa_validos(p_itens jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select not exists (
  select 1 from jsonb_array_elements(p_itens) with ordinality x(i,ord)
  cross join lateral (select i->'cabecalho_web' h) head
  where (h?'centro_custo' and (ord<>1 or jsonb_typeof(h->'centro_custo') is distinct from 'string'
       or (h->>'centro_custo' = any(array[
         'CENTRO DE CUSTO CSC (CENTRO DE SERVIÇO COMPARTILHADO)',
         'CENTRO DE CUSTO FÁBRICA',
         'CENTRO DE CUSTO FÁBRICA / ADMINISTRATIVO',
         'CENTRO DE CUSTO FÁBRICA / PRODUÇÃO',
         'CENTRO DE CUSTO MARKETING',
         'CENTRO DE CUSTO PRESIDÊNCIA',
         'CENTRO DE CUSTO TRANSPORTADORA (CAMINHÕES)',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO ANASTACIO',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO BANDEIRANTES',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO CAMPO GRANDE',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO CASSILANDIA',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO COXIM',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO ECOMMERCE',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO PEDRO GOMES',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / CENTRO DE CUSTO RIO VERDE',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / OFICINA COXIM',
         'LOJAS / ECOMMERCE / REPRESENTANTES / OFICINA / OFICINA RIO VERDE'
       ]::text[])) is not true))
    or (h?'vendedor_fornecedor' and (ord<>1 or jsonb_typeof(h->'vendedor_fornecedor') is distinct from 'string'
       or length(h->>'vendedor_fornecedor') not between 1 and 120
       or h->>'vendedor_fornecedor' ~ '[[:cntrl:]]'
       or btrim(h->>'vendedor_fornecedor') is distinct from h->>'vendedor_fornecedor'))
    or (h?'venda_casada' and (ord<>1 or jsonb_typeof(h->'venda_casada') is distinct from 'boolean'))
    or (ord=1 and h?'venda_casada' and h->>'finalidade' in ('Despesa','Despesas','Misto') and not (h?'centro_custo'))
 );
$function$;

commit;
