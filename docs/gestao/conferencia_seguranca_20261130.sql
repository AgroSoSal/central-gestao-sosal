CREATE OR REPLACE FUNCTION public.fn_gestao_comissoes_conferencia(p_mes date)
 RETURNS TABLE(indicador text, referencia numeric, apurado numeric, diferenca numeric, situacao text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR extract(day from p_mes)<>1 OR p_mes<date '2020-01-01' OR p_mes>date '2035-12-01' THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY WITH a AS (SELECT sum(v.valor_venda) venda,sum(v.margem_oficial) margem,sum(v.comissao_oficial) comissao,count(distinct v.vendedor_cod)::numeric vendedores FROM painel.v_comissao_faturamento_consolidado v WHERE v.mes_comercial=p_mes),
 r AS (SELECT * FROM painel.comissao_aceite_referencia x WHERE x.mes_comercial=p_mes),
 b AS (SELECT z.* FROM a LEFT JOIN r ON true CROSS JOIN LATERAL (VALUES ('Venda',r.total_venda_relatorio,a.venda),('Margem',r.total_margem_relatorio,a.margem),('Comissão',r.total_comissao_relatorio,a.comissao),('Vendedores',r.vendedores::numeric,CASE WHEN a.venda IS NOT NULL THEN a.vendedores END)) z(nome,ref,real))
 SELECT b.nome,b.ref,b.real,b.real-b.ref,CASE WHEN b.real IS NULL THEN 'Sem dados' WHEN b.ref IS NULL THEN 'Sem referência oficial' WHEN abs(b.real-b.ref)<=0.01 THEN 'Confere' ELSE 'Divergente' END FROM b;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_comissoes_conferencia(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_comissoes_conferencia(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_comissoes_mensal(p_mes date)
 RETURNS TABLE(tipo text, filial text, vendedor text, venda numeric, margem numeric, comissao numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR extract(day from p_mes)<>1 OR p_mes<date '2020-01-01' OR p_mes>date '2035-12-01' THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY WITH base AS (
 SELECT 'faturamento'::text AS regime,CASE upper(btrim(v.filial)) WHEN 'SO SAL' THEN 'BDS' WHEN 'BANDEIRANTES' THEN 'BDS' WHEN 'CAMPO GRANDE' THEN 'CG' WHEN 'RIO VERDE' THEN 'RIO' WHEN 'COXIM' THEN 'CX' WHEN 'PEDRO GOMES' THEN 'PG' WHEN 'ANASTACIO' THEN 'AN' WHEN 'ANASTÁCIO' THEN 'AN' ELSE v.filial END AS loja,v.vendedor AS nome,v.valor_venda,v.margem_oficial,v.comissao_oficial FROM painel.v_comissao_faturamento_consolidado v WHERE v.mes_comercial=p_mes
 UNION ALL
 SELECT 'recebimento'::text,CASE upper(btrim(v.filial)) WHEN 'SO SAL' THEN 'BDS' WHEN 'BANDEIRANTES' THEN 'BDS' WHEN 'CAMPO GRANDE' THEN 'CG' WHEN 'RIO VERDE' THEN 'RIO' WHEN 'COXIM' THEN 'CX' WHEN 'PEDRO GOMES' THEN 'PG' WHEN 'ANASTACIO' THEN 'AN' WHEN 'ANASTÁCIO' THEN 'AN' ELSE v.filial END,v.vendedor,v.valor_venda,v.margem_oficial,v.comissao_oficial FROM painel.v_comissao_recebimentos v WHERE v.data>=p_mes AND v.data<(p_mes+interval '1 month')::date
 ) SELECT b.regime,b.loja,b.nome,sum(b.valor_venda),sum(b.margem_oficial),sum(b.comissao_oficial) FROM base b GROUP BY b.regime,b.loja,b.nome ORDER BY 1,2,3;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_comissoes_mensal(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_comissoes_mensal(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_inadimplencia_qualidade()
 RETURNS TABLE(grupos_repetidos bigint, registros_adicionais bigint, grupos_campos_iguais bigint, ultima_carga timestamp with time zone, ultimo_aceite timestamp with time zone, homologado boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 RETURN QUERY WITH d AS (SELECT count(*) n,count(distinct row(x.vencto,x.vlr_titulo,x.vlr_juros,x.vlr_desconto,x.principal_pago,x.vendedor_cod,x.portador,x.cliente_cod,x.cnpj)) payloads FROM painel.titulos_recebidos x GROUP BY x.filial,x.titulo,x.parcela,x.data_baixa,x.vlr_pago HAVING count(*)>1)
 SELECT count(*),coalesce(sum(d.n-1),0)::bigint,count(*) FILTER(WHERE d.payloads=1),(SELECT c.marco FROM painel.titulos_recebidos_controle c WHERE c.id),(SELECT a.executado_em FROM painel.titulos_recebidos_aceite a WHERE a.id),coalesce((SELECT a.aprovado AND a.executado_em>=c.marco FROM painel.titulos_recebidos_aceite a CROSS JOIN painel.titulos_recebidos_controle c WHERE a.id AND c.id),false) FROM d;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_inadimplencia_qualidade() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_inadimplencia_qualidade() TO authenticated;

-- Preserva leitura legada, sem ampliar grants; migrar consumidores antes de revogar anon.
ALTER TABLE painel.lojas ENABLE ROW LEVEL SECURITY;
CREATE POLICY gestao_legacy_bi_read ON painel.lojas FOR SELECT TO anon,authenticated USING (true);
ALTER TABLE painel.lotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY gestao_legacy_bi_read ON painel.lotes FOR SELECT TO anon,authenticated USING (true);
ALTER TABLE painel.notas_canceladas ENABLE ROW LEVEL SECURITY;
CREATE POLICY gestao_legacy_bi_read ON painel.notas_canceladas FOR SELECT TO anon,authenticated USING (true);
ALTER TABLE painel.produtos ENABLE ROW LEVEL SECURITY;
CREATE POLICY gestao_legacy_bi_read ON painel.produtos FOR SELECT TO anon,authenticated USING (true);
ALTER TABLE painel.vendedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY gestao_legacy_bi_read ON painel.vendedores FOR SELECT TO anon,authenticated USING (true);