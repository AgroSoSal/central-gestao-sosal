-- Evita recalcular cobertura e agregados para cada produto/filial.
-- Planner settings ficam restritos a esta RPC; contrato e autorização não mudam.
CREATE OR REPLACE FUNCTION public.fn_compras_carteira_necessidades(p_filial text, p_data_base date, p_codigos text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
 SET lock_timeout TO '2s'
 SET enable_nestloop TO 'off'
 SET jit TO 'off'
AS $function$
declare resultado jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN') or p_data_base is null or p_data_base<>(now() at time zone 'America/Campo_Grande')::date or (p_codigos is not null and (cardinality(p_codigos) not between 1 and 40 or exists(select 1 from unnest(p_codigos) c where c is null or length(c) not between 1 and 60))) then raise exception 'Parâmetros inválidos' using errcode='22023'; end if;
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
 'itens',coalesce((select jsonb_agg(to_jsonb(itens) order by produto_cod) from itens),'[]'::jsonb)) into resultado from foto cross join cobertura;
 return resultado;
end $function$;
