CREATE OR REPLACE FUNCTION public.fn_gestao_estoque_abc(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(curva text, skus bigint, venda_90d numeric, estoque_custo numeric, data_abc date, estoque_atualizado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY WITH a AS (
 SELECT x.produto_cod,sum(x.venda_90d) AS venda,min(x.data_fim) AS fim FROM painel.mv_abc_janelas x
 WHERE (p_filial IS NULL OR x.loja=CASE p_filial WHEN 'BDS' THEN 'Bandeirantes' WHEN 'CG' THEN 'Campo Grande' WHEN 'RIO' THEN 'Rio Verde' WHEN 'CX' THEN 'Coxim' WHEN 'PG' THEN 'Pedro Gomes' WHEN 'AN' THEN 'Anastácio' END)
 GROUP BY x.produto_cod
 ), e AS (SELECT x.produto_cod,sum(x.valor) AS valor,min(x.atualizado_em) AS atualizado FROM painel.estoque x WHERE p_filial IS NULL OR x.filial=p_filial GROUP BY x.produto_cod),
 j AS (SELECT coalesce(a.produto_cod,e.produto_cod) AS codigo,a.venda,a.fim,e.valor,e.atualizado FROM a FULL JOIN e USING(produto_cod)),
 r AS (SELECT j.*,sum(greatest(j.venda,0)) OVER () AS total,coalesce(sum(greatest(j.venda,0)) OVER (ORDER BY j.venda DESC NULLS LAST,j.codigo ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0) AS anterior FROM j),
 c AS (SELECT r.*,CASE WHEN r.venda IS NULL THEN 'Sem histórico ABC' WHEN r.venda<=0 THEN 'Sem venda positiva' WHEN r.total<=0 THEN 'Sem venda positiva' WHEN r.anterior/r.total<0.8 THEN 'A' WHEN r.anterior/r.total<0.95 THEN 'B' ELSE 'C' END AS classe FROM r)
 SELECT c.classe,count(*)::bigint,sum(c.venda),sum(c.valor),min(c.fim),min(c.atualizado) FROM c GROUP BY c.classe ORDER BY c.classe;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_estoque_abc(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_estoque_abc(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_estoque_alertas(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(tipo text, filial text, produto_cod text, descricao text, qtde_estoque numeric, valor_estoque numeric, venda_90d numeric, meses_cobertos bigint, ultima_venda_mes date, atualizado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY WITH lojas AS (SELECT x.filial,min(x.atualizado_em) AS atualizado FROM painel.estoque x WHERE (p_filial IS NULL OR x.filial=p_filial) GROUP BY x.filial),
 a AS (SELECT CASE x.loja WHEN 'Bandeirantes' THEN 'BDS' WHEN 'Campo Grande' THEN 'CG' WHEN 'Rio Verde' THEN 'RIO' WHEN 'Coxim' THEN 'CX' WHEN 'Pedro Gomes' THEN 'PG' WHEN 'Anastácio' THEN 'AN' END AS loja,x.produto_cod,x.venda_90d,x.qtde_90d,x.data_fim FROM painel.mv_abc_janelas x),
 periodo AS (SELECT date_trunc('month',current_date)::date AS fim),
 cobertura AS (SELECT v.filial,count(distinct v.mes_comercial) AS meses FROM painel.mv_venda_mes_produto v,periodo d WHERE v.visao='vendido' AND v.mes_comercial>=d.fim-interval '9 months' AND v.mes_comercial<d.fim GROUP BY v.filial),
 ult AS (SELECT v.filial,v.produto_cod,max(v.mes_comercial) AS ultima FROM painel.mv_venda_mes_produto v,periodo d WHERE v.visao='vendido' AND v.dev IS FALSE AND v.qtde>0 AND v.mes_comercial<=d.fim GROUP BY v.filial,v.produto_cod),
 risco AS (SELECT 'ruptura_indicio'::text AS tipo,l.filial,a.produto_cod,p.descricao,e.qtde,e.valor,a.venda_90d,c.meses,u.ultima,l.atualizado FROM a JOIN lojas l ON l.filial=a.loja LEFT JOIN painel.estoque e ON e.filial=l.filial AND e.produto_cod=a.produto_cod LEFT JOIN painel.produtos p ON p.produto_cod=a.produto_cod LEFT JOIN cobertura c ON c.filial=l.filial LEFT JOIN ult u ON u.filial=l.filial AND u.produto_cod=a.produto_cod WHERE a.qtde_90d>0 AND a.venda_90d>0 AND a.data_fim>=current_date-7 AND l.atualizado>=now()-interval '2 days' AND (e.produto_cod IS NULL OR e.qtde<=0) ORDER BY a.venda_90d DESC,a.produto_cod LIMIT 30),
 fora AS (SELECT 'sem_venda_9m_indicio'::text AS tipo,e.filial,e.produto_cod,p.descricao,e.qtde,e.valor,a.venda_90d,c.meses,u.ultima,e.atualizado_em FROM painel.estoque e JOIN lojas l ON l.filial=e.filial JOIN cobertura c ON c.filial=e.filial AND c.meses=9 JOIN ult u ON u.filial=e.filial AND u.produto_cod=e.produto_cod CROSS JOIN periodo d LEFT JOIN painel.produtos p ON p.produto_cod=e.produto_cod LEFT JOIN a ON a.loja=e.filial AND a.produto_cod=e.produto_cod WHERE e.qtde>0 AND e.atualizado_em>=now()-interval '2 days' AND u.ultima<d.fim-interval '9 months' ORDER BY e.valor DESC NULLS LAST,e.produto_cod LIMIT 30)
 SELECT * FROM risco UNION ALL SELECT * FROM fora;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_estoque_alertas(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_estoque_alertas(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_vendedores_mes(p_mes date)
 RETURNS TABLE(filial text, vendedor_cod text, vendedor text, vendido numeric, saida numeric, lucro_saida numeric, margem numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR extract(day from p_mes)<>1 OR p_mes<date '2020-01-01' OR p_mes>date '2035-12-01' THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT v.filial,v.vendedor_cod,max(v.vendedor),sum(v.vda_bruta) FILTER (WHERE v.visao='vendido'),sum(v.vda_bruta) FILTER (WHERE v.visao='saida'),sum(v.lucro_liquido) FILTER (WHERE v.visao='saida'),sum(v.lucro_liquido) FILTER (WHERE v.visao='saida')/nullif(sum(v.vda_bruta) FILTER (WHERE v.visao='saida'),0) FROM painel.mv_venda_mes_vendedor v WHERE v.mes_comercial=p_mes AND v.linha BETWEEN 1 AND 4 AND v.visao IN ('vendido','saida') GROUP BY v.filial,v.vendedor_cod ORDER BY 4 DESC NULLS LAST;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_vendedores_mes(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_vendedores_mes(date) TO authenticated;
