-- Applied on 2026-11-30. First capture executed separately.
CREATE TABLE IF NOT EXISTS painel.gestao_estoque_snapshot_diario (
 data_base date NOT NULL, filial text NOT NULL CHECK (filial IN ('BDS','CG','RIO','CX','PG','AN')),
 estoque_custo numeric NOT NULL, cmv_90d numeric NOT NULL, skus bigint NOT NULL, data_abc date NOT NULL, estoque_carga timestamptz NOT NULL, capturado_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(data_base,filial)
);
ALTER TABLE painel.gestao_estoque_snapshot_diario ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_estoque_snapshot_diario FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.fn_gestao_estoque_historico(p_inicio date, p_fim date, p_filial text DEFAULT NULL::text)
 RETURNS TABLE(data_base date, filial text, estoque_custo numeric, cmv_90d numeric, dde numeric, skus bigint, data_abc date, estoque_carga timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_fim IS NULL OR p_fim<p_inicio OR p_fim-p_inicio>366 OR (p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN')) THEN RAISE EXCEPTION 'Parametros invalidos' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT s.data_base,s.filial,s.estoque_custo,s.cmv_90d,CASE WHEN s.cmv_90d>0 THEN s.estoque_custo*90/s.cmv_90d END,s.skus,s.data_abc,s.estoque_carga
 FROM painel.gestao_estoque_snapshot_diario s WHERE s.data_base BETWEEN p_inicio AND p_fim AND (p_filial IS NULL OR s.filial=p_filial) ORDER BY s.data_base,s.filial;
END $function$;
CREATE OR REPLACE FUNCTION painel.gestao_capturar_estoque_diario()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
 SET statement_timeout TO '8s'
 SET lock_timeout TO '1s'
AS $function$
DECLARE d date := (now() AT TIME ZONE 'America/Campo_Grande')::date; n integer;
BEGIN
 IF NOT pg_try_advisory_xact_lock(28371130) THEN RETURN 0; END IF;
 IF EXISTS (SELECT 1 FROM painel.gestao_estoque_snapshot_diario s WHERE s.data_base=d) THEN RETURN 0; END IF;
 WITH e AS (
 SELECT x.filial,sum(x.valor) AS valor,count(*) AS skus,min(x.atualizado_em) AS carga
 FROM painel.estoque x WHERE x.filial IN ('BDS','CG','RIO','CX','PG','AN') GROUP BY x.filial
 HAVING count(*)=count(x.valor) AND count(*)=count(x.atualizado_em) AND count(*)=count(DISTINCT x.produto_cod)
 AND (min(x.atualizado_em) AT TIME ZONE 'America/Campo_Grande')::date=d
 AND (max(x.atualizado_em) AT TIME ZONE 'America/Campo_Grande')::date=d
 ), a AS (
 SELECT CASE x.loja WHEN 'Bandeirantes' THEN 'BDS' WHEN 'Campo Grande' THEN 'CG' WHEN 'Rio Verde' THEN 'RIO' WHEN 'Coxim' THEN 'CX' WHEN 'Pedro Gomes' THEN 'PG' WHEN 'Anastácio' THEN 'AN' END AS filial,
 sum(x.custo_90d) AS cmv,min(x.data_fim) AS fim FROM painel.mv_abc_janelas x GROUP BY x.loja
 HAVING count(*)=count(x.custo_90d) AND min(x.data_fim)=max(x.data_fim) AND min(x.data_fim) BETWEEN d-7 AND d
 ), validos AS (SELECT e.*,a.cmv,a.fim FROM e JOIN a USING(filial))
 INSERT INTO painel.gestao_estoque_snapshot_diario(data_base,filial,estoque_custo,cmv_90d,skus,data_abc,estoque_carga)
 SELECT d,v.filial,v.valor,v.cmv,v.skus,v.fim,v.carga FROM validos v WHERE (SELECT count(*) FROM validos)=6 AND (SELECT count(DISTINCT fim) FROM validos)=1
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $function$;
REVOKE ALL ON FUNCTION painel.gestao_capturar_estoque_diario() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_gestao_estoque_historico(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_estoque_historico(date,date,text) TO authenticated;
SELECT cron.schedule('gestao_estoque_snapshot_diario','10 9 * * *',$job$SET statement_timeout='10s'; SELECT painel.gestao_capturar_estoque_diario();$job$);
