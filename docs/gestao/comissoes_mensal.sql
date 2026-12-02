-- Master-only aggregate; no new direct grants to painel tables.
CREATE OR REPLACE FUNCTION public.fn_gestao_comissoes_mensal(p_mes date)
RETURNS TABLE(tipo text, filial text, vendedor text, venda numeric, margem numeric, comissao numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' SET statement_timeout = '8s'
AS $$
BEGIN
  IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN
    RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501';
  END IF;
  IF p_mes IS NULL OR extract(day from p_mes)<>1 OR p_mes<date '2020-01-01' OR p_mes>date '2035-12-01' THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
  RETURN QUERY
  SELECT 'faturamento'::text, v.filial, v.vendedor, sum(v.valor_venda), sum(v.margem_oficial), sum(v.comissao_oficial)
  FROM painel.v_comissao_faturamento_consolidado v WHERE v.mes_comercial=p_mes GROUP BY v.filial,v.vendedor
  UNION ALL
  SELECT 'recebimento'::text, v.filial, v.vendedor, sum(v.valor_venda), sum(v.margem_oficial), sum(v.comissao_oficial)
  FROM painel.v_comissao_recebimentos v WHERE v.data>=p_mes AND v.data<(p_mes+interval '1 month')::date GROUP BY v.filial,v.vendedor;
END $$;
REVOKE ALL ON FUNCTION public.fn_gestao_comissoes_mensal(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_comissoes_mensal(date) TO authenticated;
