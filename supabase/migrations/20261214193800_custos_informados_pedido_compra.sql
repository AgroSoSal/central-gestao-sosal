-- Preserve optional quoted order-level amounts in cents. Commercial total and
-- approval logic remain unchanged. This is not tax calculation or validation of fiscal treatment.
BEGIN;
CREATE FUNCTION painel.compras_custos_informados_validos(p_itens jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE item jsonb; custos jsonb; quantidade int:=0; k text; v jsonb; n numeric;
BEGIN
 IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
  custos:=item#>'{cabecalho_web,custos_informados_centavos}';
  IF custos IS NULL THEN CONTINUE; END IF;
  quantidade:=quantidade+1;
  IF quantidade>1 OR jsonb_typeof(custos) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
  FOR k,v IN SELECT key,value FROM jsonb_each(custos) LOOP
   IF k NOT IN ('ipi','icms','st','frete') OR jsonb_typeof(v) IS DISTINCT FROM 'number' THEN RETURN false; END IF;
   n:=(v::text)::numeric;
   IF n<0 OR n>99999999999 OR trunc(n)<>n THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION painel.compras_custos_informados_validos(jsonb) FROM PUBLIC,anon,authenticated;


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
 into itens,total from entrada e join painel.produtos p on p.produto_cod=e.codigo
 where coalesce(e.desconto,0) between 0 and 100 and (e.cabecalho_web is null or (jsonb_typeof(e.cabecalho_web)='object' and (e.cabecalho_web - array['data_pedido','finalidade','fornecedor_codigo','transportadora','endereco_entrega','informacoes_fiscais','custos_informados_centavos','parcelas','primeira','intervalo','condicao_digitada','data_entrega_digitada'])='{}'::jsonb)) and e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
 having count(*)=jsonb_array_length(p_itens) and count(distinct e.codigo)=count(*);
 if itens is null or total<=0 or total>100000000000 then raise exception 'Itens inválidos ou duplicados' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_requisicao::text,1));
 select m.cotacao_id into cotacao from erp.comprador_envios m where m.usuario_id=u and m.requisicao=p_requisicao;
 if cotacao is null then
   insert into public.compras_cotacao_rascunhos(filial,itens,total,observacao,criado_por) values(p_filial,itens,total,p_observacao,u) returning id into cotacao;
   insert into erp.comprador_envios values(u,p_requisicao,cotacao);
 else
   select * into existente from public.compras_cotacao_rascunhos where id=cotacao for update;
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
  if p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN')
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
      and exists (select 1 from painel.produtos p where p.produto_cod=l.produto_codigo)
    ),false),
    sum(round(l.quantidade*l.custo_unitario*(1-l.desconto_percentual/100),2))
  into v_n,v_ok,v_total from linhas l;
  if not v_ok or v_n<>jsonb_array_length(p_itens)
     or v_total is null or v_total>100000000000 then
    raise exception 'Itens inválidos ou não cadastrados' using errcode='22023';
  end if;
  insert into public.compras_cotacao_rascunhos (filial,itens,total,observacao,criado_por)
  values (p_filial,p_itens,v_total,nullif(btrim(coalesce(p_observacao,'')),''),v_user)
  returning id into v_id;
  return v_id;
end;
$function$;

COMMIT;
