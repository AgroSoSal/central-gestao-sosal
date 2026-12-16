-- Campos comerciais no cabeçalho: autorização e numeração existentes preservadas.
begin;
do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'))) is distinct from 'b901db1befa5637c452417f32f12ff89' then raise exception 'Base mudou: compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.fn_compras_salvar_cotacao_rascunho(text,jsonb,text)'))) is distinct from 'b35c382fae8865bdc3d34e62a5a482d8' then raise exception 'Base mudou: fn_compras_salvar_cotacao_rascunho(text,jsonb,text)'; end if;
 if md5(pg_get_functiondef(to_regprocedure('public.compras_pedido_web_ficha(bigint)'))) is distinct from '5087b6368344f7fe43665cdc9dfb8160' then raise exception 'Base mudou: compras_pedido_web_ficha(bigint)'; end if;
end $guard$;

create function painel.compras_dados_despesa_validos(p_itens jsonb)
returns boolean language sql immutable set search_path to 'pg_catalog'
as $cost_center$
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
    or (h?'venda_casada' and (ord<>1 or jsonb_typeof(h->'venda_casada') is distinct from 'boolean'))
    or (ord=1 and h?'venda_casada' and h->>'finalidade' in ('Despesa','Despesas','Misto') and not (h?'centro_custo'))
 );
$cost_center$;
revoke all on function painel.compras_dados_despesa_validos(jsonb) from public,anon,authenticated;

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
 where (p_filial<>'REDE' or p.grupo_subgrupo is null or p.grupo_subgrupo not in ('SERVIÇOS','MATERIAIS DE DESPESA')) and coalesce(e.desconto,0) between 0 and 100 and (e.cabecalho_web is null or (jsonb_typeof(e.cabecalho_web)='object' and (e.cabecalho_web - array['data_pedido','finalidade','fornecedor_codigo','transportadora','endereco_entrega','informacoes_fiscais','custos_informados_centavos','parcelas','primeira','intervalo','condicao_digitada','data_entrega_digitada','centro_custo','venda_casada'])='{}'::jsonb)) and e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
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
 if not painel.compras_dados_despesa_validos(p_itens) then raise exception 'Confira o centro de custo e a opção de venda casada.' using errcode='22023'; end if;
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
    'preco',e.i->'custo_unitario','desconto',e.i->'desconto_percentual','rateio',e.i->'rateio_filiais'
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
