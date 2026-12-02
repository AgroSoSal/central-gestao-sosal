CREATE OR REPLACE FUNCTION public.fn_gestao_rem_realizado_238(p_mes date)
 RETURNS TABLE(filial text, inicio date, fim date, data_vendas date, dias_observados integer, dias_periodo integer, venda_nutricao numeric, venda_saude numeric, venda_pastagem numeric, venda_outros numeric, margem_real numeric, dde_indicativo numeric, inadimplencia_ativa numeric, data_posicao date, situacao text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '6s'
AS $function$
DECLARE d date := (now() AT TIME ZONE 'America/Campo_Grande')::date; ini date; ate date; atual date;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR extract(day from p_mes)<>1 OR p_mes<date '2025-01-01' OR p_mes>date '2035-12-01' THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 ini:=(p_mes-interval '1 month'+interval '25 days')::date; ate:=p_mes+24;
 atual:=(date_trunc('month',d)+CASE WHEN extract(day from d)>25 THEN interval '1 month' ELSE interval '0 months' END)::date;
 RETURN QUERY WITH filiais AS (SELECT unnest(ARRAY['AN','BDS','CG','CX','PG','RIO']) loja),
 recencia AS (SELECT v.filial,max(v.data) ultimo,min(v.data) primeiro FROM painel.mv_venda_dia_linha v WHERE v.visao='saida' GROUP BY v.filial),
 janela AS (SELECT f.loja,r.ultimo,r.primeiro,least(ate,d,r.ultimo) corte FROM filiais f LEFT JOIN recencia r ON r.filial=f.loja),
 vendas AS (
 SELECT j.loja,j.corte,j.ultimo,j.primeiro,
 sum(v.vda_bruta) FILTER(WHERE v.linha=1) n,sum(v.vda_bruta) FILTER(WHERE v.linha=2) s,sum(v.vda_bruta) FILTER(WHERE v.linha=4) p,sum(v.vda_bruta) FILTER(WHERE v.linha=3) o,
 sum(v.lucro_liquido) FILTER(WHERE v.linha BETWEEN 1 AND 4) lucro,sum(v.vda_bruta) FILTER(WHERE v.linha BETWEEN 1 AND 4) total,
 sum(v.custo_medio) cmv,count(*) FILTER(WHERE v.linha BETWEEN 1 AND 4 AND (v.vda_bruta IS NULL OR v.lucro_liquido IS NULL)) incompletos,count(v.data) registros
 FROM janela j LEFT JOIN painel.mv_venda_dia_linha v ON v.filial=j.loja AND v.visao='saida' AND v.data BETWEEN ini AND j.corte GROUP BY j.loja,j.corte,j.ultimo,j.primeiro
 ), est AS (SELECT e.filial,sum(e.valor) valor,min((e.atualizado_em AT TIME ZONE 'America/Campo_Grande')::date) data_min,max((e.atualizado_em AT TIME ZONE 'America/Campo_Grande')::date) data_max FROM painel.estoque e GROUP BY e.filial HAVING count(*)=count(e.valor) AND count(*)=count(e.atualizado_em)),
 rc AS (SELECT max((c.atualizado_em AT TIME ZONE 'America/Campo_Grande')::date) data_carga FROM painel.cargas c WHERE lower(c.tabela)='receber'),
 carteira AS (
 SELECT r.filial,sum(r.vlr_titulo) total,coalesce(sum(r.vlr_titulo) FILTER(WHERE r.vencto<rc.data_carga),0) vencido FROM painel.receber r CROSS JOIN rc
 WHERE r.vencto>=rc.data_carga-360 AND coalesce(r.portador,'') NOT ILIKE 'CART%' AND NOT (coalesce(r.razao_social,'') ILIKE ANY(ARRAY['A3 COMERCIO DE EMBALAGENS E SERVICOS%','JH COMERCIO E SERVICOS%','RZ MANUTENCAO, COMERCIO E SERVICOS%','PC SERVICOS ADMINISTRATIVO%'])) GROUP BY r.filial HAVING count(*)=count(r.vlr_titulo)
 )
 SELECT v.loja,ini,ate,v.corte,CASE WHEN v.corte>=ini AND v.registros>0 THEN v.corte-ini+1 ELSE 0 END,ate-ini+1,
 v.n,v.s,v.p,v.o,CASE WHEN v.incompletos=0 AND v.n IS NOT NULL AND v.s IS NOT NULL AND v.p IS NOT NULL AND v.o IS NOT NULL AND v.total>0 THEN v.lucro/v.total END,
 CASE WHEN p_mes=atual AND e.data_min=d AND e.data_max=d AND v.corte>=ini AND v.cmv>0 THEN e.valor*(v.corte-ini+1)/v.cmv END,
 CASE WHEN p_mes=atual AND rc.data_carga=d AND c.total>0 THEN c.vencido/c.total END,
 CASE WHEN p_mes=atual AND e.data_min=d AND e.data_max=d AND rc.data_carga=d THEN d END,
 CASE WHEN v.registros=0 THEN 'Sem dados de saída' WHEN v.primeiro>ini OR v.corte<ate THEN 'Período parcial — não homologado' ELSE 'Período comercial observado — não homologado' END
 FROM vendas v LEFT JOIN est e ON e.filial=v.loja CROSS JOIN rc LEFT JOIN carteira c ON c.filial=v.loja ORDER BY v.loja;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_rem_realizado_238(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_rem_realizado_238(date) TO authenticated;
