CREATE OR REPLACE FUNCTION public.compras_comprador_catalogo(p_busca text, p_filial text DEFAULT 'REDE'::text, p_limite integer DEFAULT 40)
 RETURNS TABLE(produto_cod text, descricao text, marca text, fornecedor text, grupo_subgrupo text, linha integer, estoque_qtde numeric, pedido_pendente_qtde numeric, venda_qtde_90d numeric, venda_valor_90d numeric, cmv_90d numeric, ultimo_custo numeric, preco_venda_medio numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '7s'
 SET lock_timeout TO '2s'
AS $function$
declare
  v_busca text := btrim(coalesce(p_busca,''));
  v_limite integer := least(greatest(coalesce(p_limite,40),1),50);
begin
  if (p_filial = any(public.compras_minhas_filiais())) is not true then
    raise exception 'Filial não autorizada' using errcode='42501';
  end if;
  if length(v_busca)<2 or length(v_busca)>60 or
     p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') then
     raise exception 'Busca (2-60 caracteres) ou filial inválida' using errcode='22023';
  end if;
  return query
  with itens as materialized (
    select p.produto_cod,p.descricao,p.marca,p.fornecedor,p.grupo_subgrupo,p.linha
    from painel.produtos p
    where p.produto_cod ilike '%'||v_busca||'%'
       or p.descricao ilike '%'||v_busca||'%'
       or p.marca ilike '%'||v_busca||'%'
       or p.fornecedor ilike '%'||v_busca||'%'
    order by p.produto_cod
    limit v_limite
  ), estoque as (
    select e.produto_cod,sum(e.qtde) as qtd
    from painel.estoque e join itens i on i.produto_cod=e.produto_cod
    where p_filial='REDE' or e.filial=p_filial
    group by e.produto_cod
  ), abc as (
    select a.produto_cod, sum(a.qtde_90d) as qtd,
           sum(a.venda_90d) as venda, sum(a.custo_90d) as custo
    from painel.mv_abc_janelas a join itens i on i.produto_cod=a.produto_cod
    where p_filial='REDE' or a.loja=case p_filial
      when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande'
      when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim'
      when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end
    group by a.produto_cod
  ), pedidos as (
    select o.produto_codigo, sum(o.quantidade_pendente) as pendente
    from painel.alex_pedidos_em_aberto o
    join itens i on i.produto_cod=o.produto_codigo
    left join public.compras_pedido_decisoes d
      on d.loja=o.loja and d.pedido=o.pedido and d.produto_codigo=o.produto_codigo
    where (p_filial='REDE' or o.filial_nf=p_filial)
      and coalesce(d.decisao,'Aprovado')<>'Cancelar'
    group by o.produto_codigo
  ), ultima_compra as (
    select c.produto_cod, max(c.data) as ultima_data
    from painel.compras c join itens i on i.produto_cod=c.produto_cod
    where c.filial=p_filial and c.tipo='cpa' and c.dev=false and c.operacao='COMPRA DE MERCADORIA'
    group by c.produto_cod
  ), custos as (
    select c.produto_cod,
      sum(c.valor)/nullif(sum(c.qtde),0) as ultimo_custo
    from painel.compras c
    join ultima_compra u on u.produto_cod=c.produto_cod and u.ultima_data=c.data
    where c.filial=p_filial and c.tipo='cpa' and c.dev=false and c.operacao='COMPRA DE MERCADORIA'
    group by c.produto_cod
  )
  select i.produto_cod, i.descricao, i.marca, i.fornecedor,
         i.grupo_subgrupo, i.linha,
         coalesce(e.qtd,0),coalesce(p.pendente,0),
         coalesce(a.qtd,0),null::numeric,null::numeric,
         c.ultimo_custo,
         null::numeric
  from itens i
  left join estoque e on e.produto_cod=i.produto_cod
  left join pedidos p on p.produto_codigo=i.produto_cod
  left join abc a on a.produto_cod=i.produto_cod
  left join custos c on c.produto_cod=i.produto_cod
  order by i.produto_cod;
end;
$function$
;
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
    select c.data::date as dia, (sum(c.valor)/nullif(sum(c.qtde),0))::numeric as custo
    from painel.compras c where c.produto_cod=p_codigo and (p_filial='REDE' or c.filial=p_filial)
      and c.tipo='cpa' and not c.dev and c.operacao='COMPRA DE MERCADORIA' and c.data<=hoje
    group by c.data order by c.data desc limit 1
  )
  select vendas.qtde, ultima.dia, ultima.custo from vendas left join ultima on true;
end $function$
;
create or replace function public.compras_comprador_rascunhos(p_filial text) returns table(id bigint,filial text,total numeric,itens_count int,observacao text,criado_em timestamptz) language sql stable security definer set search_path='' as $$
select c.id,c.filial,c.total,jsonb_array_length(c.itens),c.observacao,c.criado_em from public.compras_cotacao_rascunhos c
where c.criado_por=auth.uid() and c.filial=p_filial and c.filial=any(public.compras_minhas_filiais()) and not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=c.id)
order by c.id desc limit 10 $$;
create or replace function public.compras_comprador_rascunho(p_id bigint) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('filial',c.filial,'itens',c.itens,'observacao',c.observacao) from public.compras_cotacao_rascunhos c
where c.id=p_id and c.criado_por=auth.uid() and c.filial=any(public.compras_minhas_filiais()) and not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=c.id) $$;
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
 select max(a.fornecedor_nome) into v_fornecedor from painel.alex_pedidos_em_aberto a where a.filial_nf=p_filial and a.fornecedor_codigo::text=p_fornecedor;
 if v_fornecedor is null then raise exception 'Fornecedor não localizado na filial' using errcode='22023'; end if;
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
end; $function$
;
CREATE OR REPLACE FUNCTION public.erp_restringir_api_funcionario()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caminho text:=current_setting('request.path',true); papel text:=current_setting('role',true); h jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
begin
 if papel is distinct from 'authenticated' then return; end if;
 -- Conta de Compras tem acesso às operações nominadas após ativação e atribuição de filial.
 -- O vínculo persiste após revogação e não depende de metadados editáveis.
 if exists (select 1 from erp.cadastros_autorizados c
             where c.usuario_id=(select auth.uid()) and c.area='compras') then
   if coalesce(h->>'accept-profile','public')='public' and coalesce(h->>'content-profile','public')='public' then
     if caminho=any(array['/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/compras_concluir_primeiro_login']) then return; end if;
     if caminho=any(array[
       '/rpc/compras_comprador_catalogo',
       '/rpc/compras_comprador_historico',
       '/rpc/compras_comprador_rascunhos',
       '/rpc/compras_comprador_rascunho',
       '/rpc/compras_minhas_filiais',
       '/rpc/compras_reposicao_operacional',
       '/rpc/compras_comprador_opcoes',
       '/rpc/compras_comprador_carteira',
       '/rpc/compras_comprador_meus_pedidos',
       '/rpc/compras_comprador_rupturas',
       '/rpc/compras_comprador_gravar',
       '/rpc/compras_comprador_enviar_rascunho',
       '/rpc/compras_comprador_previsao',
       '/rpc/compras_pedidos_operacionais',
       '/rpc/compras_entregas_operacionais'
     ]) and erp.comprador_piloto_ativo() is true and cardinality(public.compras_minhas_filiais())>0 then return; end if;
   end if;
   raise exception 'Operação fora do perfil de Compras' using errcode='42501';
 end if;
 if erp.master_ativo() then return; end if;
 if coalesce(h->>'accept-profile','public')<>'public' or coalesce(h->>'content-profile','public')<>'public' then raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501'; end if;
 if auth.uid() is not null and caminho=any(array[
 '/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/erp_remuneracao_catalogo','/rpc/erp_remuneracao_previa','/rpc/erp_remuneracao_analise','/rpc/erp_remuneracao_fechamentos','/rpc/erp_remuneracao_rotativo','/rpc/erp_remuneracao_operacao','/rpc/erp_remuneracao_resumo','/rpc/erp_remuneracao_configuracao','/rpc/erp_remuneracao_salvar_meta','/rpc/erp_remuneracao_salvar_dde','/rpc/erp_remuneracao_salvar_item','/rpc/erp_remuneracao_salvar_regua'
 ]) then return; end if;
 raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501';
end $function$
;
revoke all on function public.compras_comprador_catalogo(text,text,integer) from public,anon; grant execute on function public.compras_comprador_catalogo(text,text,integer) to authenticated;
revoke all on function public.compras_comprador_historico(text,text) from public,anon; grant execute on function public.compras_comprador_historico(text,text) to authenticated;
revoke all on function public.compras_comprador_rascunhos(text) from public,anon; grant execute on function public.compras_comprador_rascunhos(text) to authenticated;
revoke all on function public.compras_comprador_rascunho(bigint) from public,anon; grant execute on function public.compras_comprador_rascunho(bigint) to authenticated;
notify pgrst,'reload schema';