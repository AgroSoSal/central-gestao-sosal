CREATE OR REPLACE FUNCTION public.fn_gestao_despesas_mensal(p_mes date)
 RETURNS TABLE(regime text, filial text, categoria text, lancamentos bigint, valor numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR extract(day from p_mes)<>1 OR p_mes<date '2020-01-01' OR p_mes>date '2035-12-01' THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT v.regime,v.filial,coalesce(nullif(v.nivel1,''),'Sem classificação'),sum(v.lancamentos)::bigint,sum(v.valor) FROM painel.v_despesas_mes v WHERE v.mes=p_mes AND v.regime IN ('competencia','caixa') GROUP BY v.regime,v.filial,coalesce(nullif(v.nivel1,''),'Sem classificação') ORDER BY 1,2,3;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_despesas_mensal(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_despesas_mensal(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_inadimplencia_safra(p_ano integer)
 RETURNS TABLE(mes date, filial text, titulos bigint, vencido numeric, ate_5d numeric, de_6_30d numeric, de_31_60d numeric, de_61_90d numeric, apos_90d numeric, aberto numeric, homologado boolean, ultima_carga timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_ano IS NULL OR p_ano NOT BETWEEN 2025 AND 2035 THEN RAISE EXCEPTION 'Ano invalido' USING ERRCODE='22023'; END IF;
 RETURN QUERY
 SELECT v.mes_vencimento,v.filial,sum(v.titulos)::bigint,sum(v.valor_vencido),
   CASE WHEN current_date >= (v.mes_vencimento+interval '1 month - 1 day')::date+5 THEN sum(v.pago_ate_5d) END,
   CASE WHEN current_date >= (v.mes_vencimento+interval '1 month - 1 day')::date+30 THEN sum(v.pago_ate_30d-v.pago_ate_5d) END,
   CASE WHEN current_date >= (v.mes_vencimento+interval '1 month - 1 day')::date+60 THEN sum(v.pago_ate_60d-v.pago_ate_30d) END,
   CASE WHEN current_date >= (v.mes_vencimento+interval '1 month - 1 day')::date+90 THEN sum(v.pago_ate_90d-v.pago_ate_60d) END,
   CASE WHEN current_date >= (v.mes_vencimento+interval '1 month - 1 day')::date+90 THEN sum(v.pago_total-v.pago_ate_90d) END,
   sum(v.em_aberto),
   coalesce((select a.aprovado and a.executado_em >= c.marco from painel.titulos_recebidos_aceite a cross join painel.titulos_recebidos_controle c where a.id and c.id),false),
   (select c.marco from painel.titulos_recebidos_controle c where c.id)
 FROM painel.v_inadimplencia_safra_validacao v
 WHERE v.mes_vencimento >= make_date(p_ano,1,1) AND v.mes_vencimento < make_date(p_ano+1,1,1)
 GROUP BY v.mes_vencimento,v.filial ORDER BY v.mes_vencimento,v.filial;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_inadimplencia_safra(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_inadimplencia_safra(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_vendas_serie(p_ano integer)
 RETURNS TABLE(mes date, filial text, vendido numeric, saida_bruta numeric, lucro_saida numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_ano IS NULL OR p_ano NOT BETWEEN 2025 AND 2035 THEN RAISE EXCEPTION 'Ano invalido' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT v.mes_comercial,v.filial,sum(v.vda_bruta) FILTER (WHERE v.visao='vendido'),sum(v.vda_bruta) FILTER (WHERE v.visao='saida'),sum(v.lucro_liquido) FILTER (WHERE v.visao='saida') FROM painel.mv_venda_dia_linha v WHERE v.mes_comercial>=make_date(p_ano-1,1,1) AND v.mes_comercial<make_date(p_ano+1,1,1) AND v.linha BETWEEN 1 AND 4 AND v.visao IN ('vendido','saida') GROUP BY v.mes_comercial,v.filial ORDER BY 1,2;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_vendas_serie(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_vendas_serie(integer) TO authenticated;
