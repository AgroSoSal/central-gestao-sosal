-- DDL/RPCs aplicadas, dados de referência permanecem no Supabase; carga integral por arquivo SQL extraído da fonte.
CREATE TABLE IF NOT EXISTS painel.gestao_zac238_divida_dados(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, tipo text NOT NULL, instituicao text NOT NULL, credor text NOT NULL, contrato text, meses numeric[] NOT NULL, total numeric, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zac238_divida_dados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zac238_divida_dados FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zac238_fluxo_historico(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, inicio date NOT NULL, fim date NOT NULL, item text NOT NULL, linha_fluxo integer NOT NULL, grupo text NOT NULL, previsto numeric, foto date NOT NULL, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zac238_fluxo_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zac238_fluxo_historico FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zac238_grupo_empresa(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, empresa text NOT NULL, mes date NOT NULL, despesas numeric NOT NULL, pagamentos numeric NOT NULL, transferencias numeric NOT NULL, recebido_extrato numeric NOT NULL, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zac238_grupo_empresa ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zac238_grupo_empresa FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zac238_orc_dados(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, ano integer NOT NULL, grupo text NOT NULL, item text NOT NULL, tipo text NOT NULL, meses numeric[] NOT NULL, total numeric, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zac238_orc_dados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zac238_orc_dados FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zac238_orc_lojas(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, loja text NOT NULL, meses numeric[] NOT NULL, total numeric, receita_orcada numeric, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zac238_orc_lojas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zac238_orc_lojas FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zac238_rem_porte_ref(fonte_sha256 text NOT NULL, filial text NOT NULL, ano_base integer NOT NULL, receita_siscom numeric NOT NULL, meses integer NOT NULL, receita_fechada numeric, porte text, PRIMARY KEY(fonte_sha256,filial,ano_base));
ALTER TABLE painel.gestao_zac238_rem_porte_ref ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zac238_rem_porte_ref FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zacarini_238_grupo_ref(mes date NOT NULL, despesas numeric NOT NULL, pagamentos numeric NOT NULL, transferencias numeric NOT NULL, recebido_extrato numeric NOT NULL, fonte_sha256 text NOT NULL, PRIMARY KEY(mes));
ALTER TABLE painel.gestao_zacarini_238_grupo_ref ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zacarini_238_grupo_ref FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zacarini_238_metas_vendedores(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, mes date NOT NULL, filial text NOT NULL, vendedor_cod text, vendedor text NOT NULL, cargo text, gerente text, senioridade text, meta_saude numeric, meta_nutricao numeric, meta_pastagem numeric, meta_outros numeric, meta_total numeric NOT NULL, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zacarini_238_metas_vendedores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zacarini_238_metas_vendedores FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS painel.gestao_zacarini_238_rem_metas(fonte_sha256 text NOT NULL, linha_origem integer NOT NULL, mes date NOT NULL, filial text NOT NULL, meta_nutricao numeric, meta_saude numeric, meta_pastagem numeric, meta_outros numeric, meta_vendas numeric, margem_nutricao numeric, margem_saude numeric, margem_pastagem numeric, margem_outros numeric, meta_dde numeric, meta_despesas numeric, meta_inadimplencia numeric, meta_clientes numeric, meta_margem_consolidada numeric, fechado text, venda_nutricao numeric, venda_saude numeric, venda_pastagem numeric, venda_outros numeric, margem_real numeric, dde_real numeric, despesas_real numeric, inadimplencia_real numeric, clientes_real numeric, despesas_extra numeric, porte_ref text, PRIMARY KEY(fonte_sha256,linha_origem));
ALTER TABLE painel.gestao_zacarini_238_rem_metas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zacarini_238_rem_metas FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS gestao_zac_metas_mes_idx ON painel.gestao_zacarini_238_metas_vendedores(mes,filial);
CREATE OR REPLACE FUNCTION public.fn_gestao_cobranca_238(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(classe text, ordem integer, titulos bigint, valor numeric, entra_fluxo boolean, data_base date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE d date;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 SELECT (max(c.atualizado_em) AT TIME ZONE 'America/Campo_Grande')::date INTO d FROM painel.cargas c WHERE lower(c.tabela)='receber';
 IF d IS NULL THEN RETURN; END IF;
 RETURN QUERY WITH categorias AS (SELECT * FROM (VALUES (1,'Cobrança normal',true),(2,'Cobrança intensiva',true),(3,'Cobrança terceirizada (Kohl)',true),(4,'Jurídico / acordo',false),(5,'Perda provável (revisar)',false),(6,'Já em Perdas Financeiras',false),(7,'Empresa do grupo',false)) z(ord,nome,entra)),
 base AS (SELECT x.vlr_titulo v,CASE
 WHEN coalesce(x.razao_social,'') ILIKE ANY(ARRAY['A3 COMERCIO DE EMBALAGENS E SERVICOS%','JH COMERCIO E SERVICOS%','RZ MANUTENCAO, COMERCIO E SERVICOS%','PC SERVICOS ADMINISTRATIVO%']) THEN 7
 WHEN coalesce(x.portador,'') ILIKE '%PERDAS%' THEN 6 WHEN d-x.vencto>1825 THEN 5
 WHEN coalesce(x.portador,'') ILIKE '%KOHL%' THEN 3 WHEN d-x.vencto<=90 THEN 1 WHEN d-x.vencto<=365 THEN 2 ELSE 4 END ord
 FROM painel.receber x WHERE x.vencto<d AND (p_filial IS NULL OR x.filial=p_filial)),
 ag AS (SELECT b.ord,count(*) n,CASE WHEN count(*)=count(b.v) THEN sum(b.v) END soma FROM base b GROUP BY b.ord)
 SELECT c.nome,c.ord,coalesce(a.n,0),CASE WHEN a.n IS NULL THEN 0::numeric ELSE a.soma END,c.entra,d FROM categorias c LEFT JOIN ag a USING(ord) ORDER BY c.ord;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_cobranca_238(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_cobranca_238(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_dre_ref_238(p_mes date)
 RETURNS TABLE(ordem integer, rubrica text, unidade text, projetado numeric, realizado numeric, replanejado_mes numeric, acum_projetado numeric, acum_realizado numeric, ano_projetado numeric, ano_replanejado numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE ano_ref integer; mes_ref integer;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR p_mes<>date_trunc('month',p_mes)::date OR extract(year from p_mes) NOT IN (2026,2027) THEN RAISE EXCEPTION 'Referencia disponivel para 2026/2027' USING ERRCODE='22023'; END IF;
 ano_ref:=extract(year from p_mes); mes_ref:=extract(month from p_mes);
 RETURN QUERY WITH cenarios AS (
 SELECT * FROM (VALUES ('projetado','Projetado','mes',true),('realizado','Realizado','mes',ano_ref=2026 AND mes_ref<=9),('replanejado_mes','Replanejado','mes',ano_ref=2026),('acum_projetado','Projetado','acum',true),('acum_realizado','Realizado','acum',ano_ref=2026 AND mes_ref<=9),('ano_projetado','Projetado','ano',true),('ano_replanejado','Replanejado','ano',ano_ref=2026)) z(chave,tipo,periodo,existe) WHERE z.existe
 ), base AS (
 SELECT c.chave,d.grupo,d.item,CASE c.periodo WHEN 'mes' THEN d.meses[mes_ref] WHEN 'acum' THEN (SELECT sum(v) FROM unnest(d.meses[1:mes_ref]) v) ELSE d.total END v
 FROM cenarios c JOIN painel.gestao_zac238_orc_dados d ON d.tipo=c.tipo AND d.ano=ano_ref AND d.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'
 ), s AS (
 SELECT b.chave,coalesce(sum(b.v) FILTER(WHERE b.grupo='Receita'),0) receita,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Receita' AND b.item='NUTRIÇÃO'),0) nutricao,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Receita' AND b.item='SAÚDE'),0) saude,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Receita' AND b.item='OUTROS'),0) outros,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Receita' AND b.item='PASTAGEM'),0) pastagem,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Receita' AND b.item='SERVIÇO'),0) servico,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Impostos'),0) impostos,coalesce(sum(b.v) FILTER(WHERE b.grupo='CMV'),0) cmv,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Logística'),0) logistica,coalesce(sum(b.v) FILTER(WHERE b.grupo='Pessoal'),0) pessoal,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Administrativo'),0) administrativo,coalesce(sum(b.v) FILTER(WHERE b.grupo='Industrial'),0) industrial,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Taxas'),0) taxas,coalesce(sum(b.v) FILTER(WHERE b.grupo='Marketing'),0) marketing,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Despesas financeiras'),0) financeiras,coalesce(sum(b.v) FILTER(WHERE b.grupo='Outros tributos'),0) tributos,
 coalesce(sum(b.v) FILTER(WHERE b.grupo='Investimento'),0) investimentos FROM base b GROUP BY b.chave
 ), calc AS (
 SELECT s.*,s.receita+s.impostos liquida,s.receita+s.impostos+s.cmv bruto,s.logistica+s.pessoal+s.administrativo+s.industrial+s.taxas+s.marketing despesas FROM s
 ), c2 AS (SELECT c.*,c.bruto+c.despesas ebitda,c.bruto+c.despesas+c.financeiras+c.tributos lucro FROM calc c),
 linhas AS (
 SELECT c.chave,z.* FROM c2 c CROSS JOIN LATERAL (VALUES
 (8,'Receita bruta','money',c.receita),(9,'Nutrição','money',c.nutricao),(10,'Saúde','money',c.saude),(11,'Outros','money',c.outros),(12,'Pastagem','money',c.pastagem),(13,'Serviço','money',c.servico),
 (14,'(-) Impostos sobre vendas','money',c.impostos),(15,'Receita líquida','money',c.liquida),(16,'(-) CMV','money',c.cmv),(17,'Lucro bruto','money',c.bruto),(18,'Margem bruta','percent',CASE WHEN c.receita=0 THEN 0 ELSE c.bruto/c.receita END),
 (19,'(-) Logística','money',c.logistica),(20,'(-) Pessoal','money',c.pessoal),(21,'(-) Administrativo','money',c.administrativo),(22,'(-) Industrial','money',c.industrial),(23,'(-) Taxas','money',c.taxas),(24,'(-) Marketing (líquido de VPC)','money',c.marketing),(25,'Total de despesas','money',c.despesas),(26,'EBITDA (resultado operacional)','money',c.ebitda),(27,'Margem EBITDA','percent',CASE WHEN c.receita=0 THEN 0 ELSE c.ebitda/c.receita END),
 (28,'(-) Despesas financeiras','money',c.financeiras),(29,'(-) Outros tributos (IRPJ/CSLL)','money',c.tributos),(30,'Lucro líquido','money',c.lucro),(31,'Margem líquida','percent',CASE WHEN c.receita=0 THEN 0 ELSE c.lucro/c.receita END),(32,'(-) Investimentos','money',c.investimentos),(33,'Resultado após investimentos','money',c.lucro+c.investimentos)) z(ord,nome,unid,valor)
 )
 SELECT l.ord,l.nome,l.unid,max(l.valor) FILTER(WHERE l.chave='projetado'),max(l.valor) FILTER(WHERE l.chave='realizado'),max(l.valor) FILTER(WHERE l.chave='replanejado_mes'),max(l.valor) FILTER(WHERE l.chave='acum_projetado'),max(l.valor) FILTER(WHERE l.chave='acum_realizado'),max(l.valor) FILTER(WHERE l.chave='ano_projetado'),max(l.valor) FILTER(WHERE l.chave='ano_replanejado') FROM linhas l GROUP BY l.ord,l.nome,l.unid ORDER BY l.ord;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_dre_ref_238(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_dre_ref_238(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_fin_detalhe_238(p_tipo text, p_mes date DEFAULT NULL::date)
 RETURNS TABLE(dados jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE ano_ref integer; mes_ref integer;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 ano_ref:=extract(year from p_mes); mes_ref:=extract(month from p_mes);
 IF p_tipo IN ('orcamento','divida') AND (p_mes IS NULL OR p_mes<>date_trunc('month',p_mes)::date) THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 CASE p_tipo
 WHEN 'orcamento' THEN RETURN QUERY SELECT jsonb_build_object('grupo',d.grupo,'item',d.item,'tipo',d.tipo,'valor',d.meses[mes_ref],'total',d.total) FROM painel.gestao_zac238_orc_dados d WHERE d.ano=ano_ref AND d.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' AND (d.tipo<>'Realizado' OR mes_ref<=9) ORDER BY d.grupo,d.item,d.tipo,d.linha_origem;
 WHEN 'divida' THEN RETURN QUERY SELECT jsonb_build_object('tipo',d.tipo,'instituicao',d.instituicao,'credor',d.credor,'contrato',d.contrato,'valor',d.meses[mes_ref],'total',d.total) FROM painel.gestao_zac238_divida_dados d WHERE ano_ref=2026 AND d.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' ORDER BY d.tipo,d.instituicao,d.linha_origem;
 WHEN 'lojas' THEN RETURN QUERY SELECT jsonb_build_object('loja',d.loja,'valor_mes',CASE WHEN ano_ref=2027 THEN d.meses[mes_ref] END,'total',d.total,'receita_orcada',d.receita_orcada) FROM painel.gestao_zac238_orc_lojas d WHERE d.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' ORDER BY d.linha_origem;
 WHEN 'fluxo' THEN RETURN QUERY SELECT to_jsonb(d)-'fonte_sha256'-'linha_origem' FROM painel.gestao_zac238_fluxo_historico d WHERE d.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' ORDER BY d.inicio,d.linha_fluxo;
 WHEN 'grupo' THEN RETURN QUERY SELECT to_jsonb(d)-'fonte_sha256'-'linha_origem'||jsonb_build_object('diferenca_despesas',d.despesas-d.pagamentos-d.transferencias,'diferenca_registro',d.recebido_extrato+d.pagamentos+d.transferencias) FROM painel.gestao_zac238_grupo_empresa d WHERE d.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' ORDER BY d.mes,d.empresa;
 ELSE RAISE EXCEPTION 'Tipo de consulta invalido' USING ERRCODE='22023';
 END CASE;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_fin_detalhe_238(text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_fin_detalhe_238(text,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_grupo_ref_238()
 RETURNS TABLE(mes date, despesas numeric, pagamentos numeric, transferencias numeric, recebido_extrato numeric, diferenca_despesas numeric, diferenca_registro numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT g.mes,g.despesas,g.pagamentos,g.transferencias,g.recebido_extrato,g.despesas-g.pagamentos-g.transferencias,g.recebido_extrato+g.pagamentos+g.transferencias FROM painel.gestao_zacarini_238_grupo_ref g ORDER BY g.mes;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_grupo_ref_238() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_grupo_ref_238() TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_inadimplencia_pdd_238(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(faixa text, ordem integer, titulos bigint, valor numeric, pct_carteira numeric, taxa_pdd numeric, pdd numeric, data_base date, carteira_ativa boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE d date;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 SELECT (max(c.atualizado_em) AT TIME ZONE 'America/Campo_Grande')::date INTO d FROM painel.cargas c WHERE lower(c.tabela)='receber';
 IF d IS NULL THEN RETURN; END IF;
 RETURN QUERY WITH faixas AS (
 SELECT * FROM (VALUES (1,'A vencer',0.01::numeric,true),(2,'Vencido 1–30',0.03,true),(3,'Vencido 31–90',0.10,true),(4,'Vencido 91–180',0.30,true),(5,'Vencido 181–360',0.60,true),(6,'Vencido acima de 360',1.00,false),(7,'Cartões excluídos',NULL,false),(8,'Empresas do grupo excluídas',NULL,false),(9,'Sem vencimento',NULL,false)) z(ord,nome,taxa,ativa)
 ), classificados AS (
 SELECT x.vlr_titulo AS v,CASE
 WHEN coalesce(x.razao_social,'') ILIKE ANY(ARRAY['A3 COMERCIO DE EMBALAGENS E SERVICOS%','JH COMERCIO E SERVICOS%','RZ MANUTENCAO, COMERCIO E SERVICOS%','PC SERVICOS ADMINISTRATIVO%']) THEN 8
 WHEN coalesce(x.portador,'') ILIKE 'CART%' THEN 7
 WHEN x.vencto IS NULL THEN 9
 WHEN x.vencto>=d THEN 1 WHEN d-x.vencto<=30 THEN 2 WHEN d-x.vencto<=90 THEN 3 WHEN d-x.vencto<=180 THEN 4 WHEN d-x.vencto<=360 THEN 5 ELSE 6 END AS ord
 FROM painel.receber x WHERE p_filial IS NULL OR x.filial=p_filial
 ), ag AS (
 SELECT c.ord,count(*) n,CASE WHEN count(*)=count(c.v) THEN sum(c.v) END soma FROM classificados c GROUP BY c.ord
 ), total AS (SELECT count(*) n, count(v) validos, sum(v) FILTER(WHERE ord<=6) carteira FROM classificados)
 SELECT f.nome,f.ord,coalesce(a.n,0),CASE WHEN a.n IS NULL THEN 0::numeric ELSE a.soma END,
 CASE WHEN f.ord<=6 AND t.validos=t.n THEN coalesce(a.soma,0)/nullif(t.carteira,0) END,
 f.taxa,CASE WHEN f.taxa IS NOT NULL THEN CASE WHEN a.n IS NULL THEN 0::numeric ELSE a.soma*f.taxa END END,d,f.ativa
 FROM faixas f LEFT JOIN ag a USING(ord) CROSS JOIN total t WHERE t.n>0 ORDER BY f.ord;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_inadimplencia_pdd_238(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_inadimplencia_pdd_238(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_metas_vendedores_238(p_mes date)
 RETURNS TABLE(filial text, vendedor_cod text, vendedor text, meta_saude numeric, meta_nutricao numeric, meta_pastagem numeric, meta_outros numeric, meta_total numeric, vendido numeric, atingimento numeric, situacao text, linha_origem integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR p_mes<>date_trunc('month',p_mes)::date THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY WITH metas AS (
 SELECT m.*,count(*) OVER(PARTITION BY m.filial,m.vendedor_cod) duplicados FROM painel.gestao_zacarini_238_metas_vendedores m WHERE m.mes=p_mes AND m.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'
 ), vendas AS (
 SELECT v.filial,v.vendedor_cod,sum(v.vda_bruta) vendido FROM painel.mv_venda_mes_vendedor v WHERE v.mes_comercial=p_mes AND v.visao='vendido' AND v.linha BETWEEN 1 AND 4 GROUP BY v.filial,v.vendedor_cod
 )
 SELECT m.filial,m.vendedor_cod,m.vendedor,m.meta_saude,m.meta_nutricao,m.meta_pastagem,m.meta_outros,m.meta_total,
 CASE WHEN m.duplicados=1 THEN v.vendido END,CASE WHEN m.duplicados=1 AND m.meta_total>0 THEN v.vendido/m.meta_total END,
 CASE WHEN m.vendedor_cod IS NULL THEN 'Sem código na fonte' WHEN m.duplicados>1 THEN 'Código repetido na meta' WHEN v.vendido IS NULL THEN 'Sem venda localizada' WHEN m.meta_total<=0 THEN 'Sem meta positiva' ELSE 'Comparação indicativa' END,m.linha_origem
 FROM metas m LEFT JOIN vendas v ON v.filial=m.filial AND v.vendedor_cod=m.vendedor_cod ORDER BY m.filial,m.vendedor,m.linha_origem;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_metas_vendedores_238(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_metas_vendedores_238(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_rem_metas_238(p_mes date)
 RETURNS SETOF painel.gestao_zacarini_238_rem_metas
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR p_mes<>date_trunc('month',p_mes)::date THEN RAISE EXCEPTION 'Competencia invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT r.* FROM painel.gestao_zacarini_238_rem_metas r WHERE r.mes=p_mes AND r.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' ORDER BY r.filial;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_rem_metas_238(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_rem_metas_238(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_rem_porte_238(p_ano integer)
 RETURNS TABLE(filial text, ano_base integer, receita_siscom numeric, meses integer, receita_fechada numeric, porte text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT r.filial,r.ano_base,r.receita_siscom,r.meses,r.receita_fechada,r.porte FROM painel.gestao_zac238_rem_porte_ref r WHERE r.ano_base=p_ano-1 AND r.fonte_sha256='1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d' ORDER BY r.filial;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_rem_porte_238(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_rem_porte_238(integer) TO authenticated;
