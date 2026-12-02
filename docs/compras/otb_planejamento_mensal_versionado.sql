CREATE TABLE IF NOT EXISTS painel.gestao_otb_planejamento_mensal (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, mes date NOT NULL CHECK(mes=date_trunc('month',mes)::date AND mes BETWEEN date '2025-01-01' AND date '2035-12-01'), valores jsonb NOT NULL, justificativa text NOT NULL CHECK(length(trim(justificativa)) BETWEEN 5 AND 500), registrado_em timestamptz NOT NULL DEFAULT now(), registrado_por uuid NOT NULL);
ALTER TABLE painel.gestao_otb_planejamento_mensal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_otb_planejamento_mensal FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS gestao_otb_planejamento_mes_idx ON painel.gestao_otb_planejamento_mensal(mes,id DESC);
CREATE OR REPLACE FUNCTION public.fn_gestao_otb_planejamento_listar(p_inicio date, p_fim date, p_historico boolean DEFAULT false)
 RETURNS TABLE(id bigint, mes date, valores jsonb, justificativa text, registrado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_fim IS NULL OR p_inicio<>date_trunc('month',p_inicio)::date OR p_fim<>date_trunc('month',p_fim)::date OR p_fim<p_inicio OR p_fim>p_inicio+interval '15 months' OR (p_historico AND p_inicio<>p_fim) THEN RAISE EXCEPTION 'Intervalo inválido' USING ERRCODE='22023'; END IF;
 IF p_historico THEN
 RETURN QUERY SELECT a.id,a.mes,a.valores,a.justificativa,a.registrado_em FROM painel.gestao_otb_planejamento_mensal a WHERE a.mes=p_inicio ORDER BY a.id DESC LIMIT 20;
 ELSE
 RETURN QUERY SELECT DISTINCT ON (a.mes) a.id,a.mes,a.valores,a.justificativa,a.registrado_em FROM painel.gestao_otb_planejamento_mensal a WHERE a.mes BETWEEN p_inicio AND p_fim ORDER BY a.mes,a.id DESC;
 END IF;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_otb_planejamento_listar(date,date,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_otb_planejamento_listar(date,date,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_otb_planejamento_salvar(p_mes date, p_valores jsonb, p_justificativa text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE k text; v numeric; id_novo bigint;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR p_mes<>date_trunc('month',p_mes)::date OR p_mes NOT BETWEEN date '2025-01-01' AND date '2035-12-01' OR p_valores IS NULL OR jsonb_typeof(p_valores)<>'object' OR length(p_valores::text)>10000 OR p_justificativa IS NULL OR length(trim(p_justificativa)) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Planejamento mensal inválido' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_valores))<>21 THEN RAISE EXCEPTION 'Preencha as 21 premissas da competência' USING ERRCODE='22023'; END IF;
 FOREACH k IN ARRAY ARRAY['fluxo_meta_comercial_mes','fluxo_extra_saude_mes','proj_faturamento_noventa','proj_faturamento_plano','proj_faturamento_historico','proj_entrega_noventa_linha_1','proj_entrega_noventa_linha_2','proj_entrega_noventa_linha_3','proj_entrega_noventa_linha_4','proj_entrega_plano_linha_1','proj_entrega_plano_linha_2','proj_entrega_plano_linha_3','proj_entrega_plano_linha_4','proj_entrega_historico_linha_1','proj_entrega_historico_linha_2','proj_entrega_historico_linha_3','proj_entrega_historico_linha_4','proj_cmv_base_linha_1','proj_cmv_base_linha_2','proj_cmv_base_linha_3','proj_cmv_base_linha_4'] LOOP
   IF jsonb_typeof(p_valores->k) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Premissa ausente: %',k USING ERRCODE='22023'; END IF;
   v:=(p_valores->>k)::numeric;
   IF v<0 OR v>1000000000000 OR (k LIKE 'proj_entrega_noventa_%' AND v<=0) THEN RAISE EXCEPTION 'Premissa fora do intervalo: %',k USING ERRCODE='22023'; END IF;
 END LOOP;
 INSERT INTO painel.gestao_otb_planejamento_mensal(mes,valores,justificativa,registrado_por) VALUES(p_mes,p_valores,trim(p_justificativa),(SELECT auth.uid())) RETURNING id INTO id_novo;
 RETURN id_novo;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_otb_planejamento_salvar(date,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_otb_planejamento_salvar(date,jsonb,text) TO authenticated;
