CREATE OR REPLACE FUNCTION public.fn_gestao_recencia_fontes()
 RETURNS TABLE(fonte text, escopo text, carga_em timestamp with time zone, data_referencia date, linhas bigint, situacao text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE d date := (now() AT TIME ZONE 'America/Campo_Grande')::date;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT 'SISCOM · '||c.tabela,c.filial,c.atualizado_em,(c.atualizado_em AT TIME ZONE 'America/Campo_Grande')::date,c.linhas,
 CASE WHEN c.atualizado_em IS NULL THEN 'Sem data de carga' WHEN (c.atualizado_em AT TIME ZONE 'America/Campo_Grande')::date=d THEN 'Carga registrada hoje' WHEN (c.atualizado_em AT TIME ZONE 'America/Campo_Grande')::date<d THEN 'Carga anterior' ELSE 'Data futura — revisar' END
 FROM painel.cargas c WHERE c.tabela IN ('compras','despesas','estoque','lotes','notas_canceladas','receber','recebidos','vendas')
 UNION ALL SELECT 'ABC · janela de venda','Rede',NULL::timestamptz,min(a.data_fim),count(*),CASE WHEN count(*)=0 THEN 'Sem dados' WHEN min(a.data_fim) IS NULL OR min(a.data_fim)<>max(a.data_fim) THEN 'Datas diferentes — revisar' WHEN min(a.data_fim)<d-7 THEN 'Defasado (>7 dias)' WHEN min(a.data_fim)>d THEN 'Data futura — revisar' ELSE 'Janela de referência' END FROM painel.mv_abc_janelas a
 UNION ALL SELECT 'Comissões · importações','Rede',max(c.importado_em),max(c.data),count(*),'Último registro importado; não comprova cobertura' FROM painel.v_comissao_relatorios_classificados c
 UNION ALL SELECT 'Extratos · posição por conta','Rede',max(e.importado_em_utc),min(e.data_ultimo_saldo),count(*),count(*) FILTER(WHERE e.conciliado_com_banco)::text||'/'||count(*)::text||' contas conciliadas; referência = saldo mais antigo' FROM painel.v_sosal_recencia_extratos e
 ORDER BY 1,2;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_recencia_fontes() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_recencia_fontes() TO authenticated;
