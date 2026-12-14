-- Novo pedido: catálogo compartilhado, filial e permissões do pedido inalteradas.
-- Código conflitante não é copiado para uma filial nova. Se houver cadastro
-- local inequívoco, conserva-se somente esse vínculo local.
BEGIN;
CREATE FUNCTION painel.compras_catalogo_fornecedores_rede(p_filial text)
RETURNS TABLE(codigo text,nome text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH fonte AS (
  SELECT btrim(o.fornecedor_codigo::text) codigo, btrim(o.fornecedor_nome) nome,
   upper(regexp_replace(btrim(o.fornecedor_nome),'[[:space:]]+',' ','g')) nome_normalizado, o.filial_nf=p_filial local
  FROM painel.alex_pedidos_em_aberto o
  WHERE o.filial_nf IN ('BDS','CG','RIO','CX','PG','AN')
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
 WHERE p_filial IN ('REDE','BDS','CG','RIO','CX','PG','AN')
 AND (g.nomes_locais=1 OR g.nomes_rede=1)
 UNION ALL
 SELECT h.codigo,h.nome FROM historico h
 WHERE p_filial IN ('REDE','BDS','CG','RIO','CX','PG','AN');
$$;
REVOKE ALL ON FUNCTION painel.compras_catalogo_fornecedores_rede(text) FROM PUBLIC,anon,authenticated;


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
  if p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') then
    raise exception 'Filial inválida' using errcode='22023';
  end if;
  return query select f.codigo,f.nome
  from painel.compras_catalogo_fornecedores_rede(p_filial) f
  order by f.nome,f.codigo;
end $function$;

CREATE OR REPLACE FUNCTION public.compras_comprador_opcoes(p_filial text, p_busca text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare opcoes jsonb; termo text:=trim(left(coalesce(p_busca,''),100));
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 select jsonb_build_object('fornecedores',(select coalesce(jsonb_agg(to_jsonb(f) order by nome),'[]') from (select s.codigo,s.nome from painel.compras_catalogo_fornecedores_rede(p_filial) s) f),
 'produtos',(select coalesce(jsonb_agg(to_jsonb(prod) order by nome,codigo),'[]') from (select p.produto_cod codigo,p.descricao nome from painel.produtos p where length(termo)>=2 and strpos(lower(concat_ws(' ',p.produto_cod,p.descricao)),lower(termo))>0 order by p.descricao,p.produto_cod limit 40) prod)) into opcoes;
 return opcoes;
end; $function$;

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
 select s.nome into v_fornecedor from painel.compras_catalogo_fornecedores_rede(p_filial) s where s.codigo=btrim(p_fornecedor);
 if v_fornecedor is null then raise exception 'Fornecedor não localizado no catálogo ou código com cadastro divergente' using errcode='22023'; end if;
 select c.nome into v_nome from erp.cadastros_autorizados c where c.usuario_id=u and c.status='ativado' and c.area='compras';
 with entrada as (select * from jsonb_to_recordset(p_itens) as x(codigo text,quantidade numeric,custo numeric,desconto numeric,cabecalho_web jsonb))
 select jsonb_agg((case when e.cabecalho_web is null then '{}'::jsonb else jsonb_build_object('cabecalho_web',e.cabecalho_web) end) || jsonb_build_object('produto_codigo',e.codigo,'descricao',p.descricao,'quantidade',e.quantidade,'custo_unitario',e.custo,'desconto_percentual',coalesce(e.desconto,0),'marca',p.marca,'fornecedor',v_fornecedor,'comprador',v_nome,'frete',p_frete,'condicao_pagamento',trim(p_condicao),'prazo_entrega_dias',greatest(p_entrega-current_date,0),'chegada_prevista',p_entrega,'rateio_filiais',null) order by (e.cabecalho_web is null),e.codigo),sum(round(e.quantidade*e.custo*(1-coalesce(e.desconto,0)/100),2))
 into itens,total from entrada e join painel.produtos p on p.produto_cod=e.codigo
 where coalesce(e.desconto,0) between 0 and 100 and (e.cabecalho_web is null or (jsonb_typeof(e.cabecalho_web)='object' and (e.cabecalho_web - array['data_pedido','finalidade','fornecedor_codigo','transportadora','endereco_entrega','informacoes_fiscais','parcelas','primeira','intervalo','condicao_digitada','data_entrega_digitada'])='{}'::jsonb)) and e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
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

COMMIT;
