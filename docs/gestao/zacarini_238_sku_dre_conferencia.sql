CREATE OR REPLACE FUNCTION public.fn_gestao_abc_sku_238(p_filial text DEFAULT NULL::text, p_alerta text DEFAULT NULL::text, p_limite integer DEFAULT 30)
 RETURNS TABLE(produto_cod text, descricao text, grupo_subgrupo text, curva text, qtde_prevista numeric, venda_prevista numeric, margem_prevista numeric, qtde_estoque numeric, estoque_custo numeric, dde_previsto numeric, alerta text, custo_extra numeric, custo_pendente boolean, data_abc date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE loja_escolhida text;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 IF p_alerta IS NOT NULL AND p_alerta NOT IN ('Excesso','Ruptura','Sem giro','Todos') THEN RAISE EXCEPTION 'Alerta invalido' USING ERRCODE='22023'; END IF;
 IF p_limite IS NULL OR p_limite NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Limite invalido' USING ERRCODE='22023'; END IF;
 loja_escolhida:=CASE p_filial WHEN 'BDS' THEN 'Bandeirantes' WHEN 'CG' THEN 'Campo Grande' WHEN 'RIO' THEN 'Rio Verde' WHEN 'CX' THEN 'Coxim' WHEN 'PG' THEN 'Pedro Gomes' WHEN 'AN' THEN 'Anastácio' END;
 RETURN QUERY WITH fonte AS (
 SELECT a.* FROM painel.mv_abc_janelas a WHERE a.loja IN ('Bandeirantes','Campo Grande','Rio Verde','Pedro Gomes','Coxim','Anastácio')
 ), comparaveis AS (
 SELECT f.produto_cod,sum(f.qtde_90d)/nullif(sum(f.qtde_base_aa),0) crescimento FROM fonte f WHERE f.loja IN ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde') AND (p_filial IS NULL OR p_filial IN ('CX','AN') OR f.loja=loja_escolhida) GROUP BY f.produto_cod
 ), grupos AS (
 SELECT f.grupo_subgrupo,sum(f.qtde_90d)/nullif(sum(f.qtde_base_aa),0) crescimento FROM fonte f WHERE f.loja IN ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde') AND (p_filial IS NULL OR p_filial IN ('CX','AN') OR f.loja=loja_escolhida) GROUP BY f.grupo_subgrupo
 ), vendas AS (
 SELECT f.produto_cod,max(f.grupo_subgrupo) grupo,sum(f.qtde_90d) d,sum(f.venda_90d) e,sum(f.custo_90d) custo,sum(f.qtde_prox_aa) FILTER(WHERE f.loja<>'Anastácio') h,sum(f.qtde_90d) FILTER(WHERE f.loja='Anastácio') i,sum(f.qtde_prox_aa) qp,sum(f.venda_prox_aa) vp,sum(f.custo_prox_aa) cp,max(f.data_fim) fim FROM fonte f WHERE p_filial IS NULL OR f.loja=loja_escolhida GROUP BY f.produto_cod
 ), estoque AS (
 SELECT e.produto_cod,sum(e.qtde) q,sum(e.valor) r FROM painel.estoque e WHERE p_filial IS NULL OR e.filial=p_filial GROUP BY e.produto_cod
 ), custos AS (
 SELECT c.dimensao codigo,max(c.valor) custo_extra FROM public.compras_dashboard_config_237 c WHERE c.grupo='producao_referencia' AND c.codigo='producao_custo_extra_un_'||c.dimensao AND c.competencia IS NULL AND c.versao='2.3.7' AND c.situacao IN ('referencia','homologado') AND c.origem_aba='Produção Própria' AND c.valor>=0 GROUP BY c.dimensao
 ), universo AS (
 SELECT f.produto_cod FROM fonte f UNION SELECT e.produto_cod FROM painel.estoque e
 ), base AS (
 SELECT u.produto_cod,p.descricao,coalesce(p.grupo_subgrupo,v.grupo) grupo,coalesce(v.d,0) d,coalesce(v.e,0) e,coalesce(v.custo,0) custo,coalesce(v.h,0) h,coalesce(v.i,0) i,v.qp,v.vp,v.cp,coalesce(s.q,0) q,coalesce(s.r,0) r,coalesce(c.custo_extra,0) extra,CASE WHEN p.descricao ILIKE '%SO SAL%' AND coalesce(p.grupo_subgrupo,v.grupo) IN ('1.LINHA NUTRIÇÃO / MINERAL E PROTEICO','1.LINHA NUTRIÇÃO / NUCLEO E PREMIX','1.LINHA NUTRIÇÃO / RAÇÃO SÓ SAL') AND c.codigo IS NULL THEN 1 ELSE 0 END pendente,greatest(0,least(4,coalesce(k.crescimento,g.crescimento,1))) m
 FROM universo u LEFT JOIN vendas v ON v.produto_cod=u.produto_cod LEFT JOIN estoque s ON s.produto_cod=u.produto_cod LEFT JOIN painel.produtos p ON p.produto_cod=u.produto_cod LEFT JOIN comparaveis k ON k.produto_cod=u.produto_cod LEFT JOIN grupos g ON g.grupo_subgrupo=coalesce(p.grupo_subgrupo,v.grupo) LEFT JOIN custos c ON c.codigo=u.produto_cod
 ), previsto AS (
 SELECT b.*,b.m*b.h+b.i n FROM base b
 ), calc AS (
 SELECT v.*,v.n*CASE WHEN v.d>0 THEN v.e/v.d ELSE coalesce(v.vp/nullif(v.qp,0),0) END venda,
 v.n*(CASE WHEN v.d>0 THEN (v.e-v.custo)/v.d ELSE coalesce((v.vp-v.cp)/nullif(v.qp,0),0) END-v.extra) margem
 FROM previsto v
 ), acum AS (
 SELECT c.*,sum(CASE WHEN c.margem>0 AND c.grupo IS DISTINCT FROM '1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN c.margem ELSE 0 END) OVER(ORDER BY c.margem DESC RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) acumulado,
 sum(CASE WHEN c.margem>0 AND c.grupo IS DISTINCT FROM '1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN c.margem ELSE 0 END) OVER() total
 FROM calc c
 ), classificado AS (
 SELECT a.*,CASE WHEN a.grupo='1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN 'MP' WHEN a.margem<=0 OR a.total<=0 THEN 'C' WHEN a.acumulado/a.total<=0.8 THEN 'A' WHEN a.acumulado/a.total<=0.95 THEN 'B' ELSE 'C' END classe FROM acum a
 )
 , alertas AS (SELECT c.*,CASE WHEN c.classe='MP' THEN NULL WHEN c.n>0 AND c.q<=0 THEN 'Ruptura' WHEN c.q>0 AND c.n<=0 THEN 'Sem giro' WHEN c.n>0 AND c.q*90/c.n>60 THEN 'Excesso' END AS alerta_calc FROM classificado c)
 SELECT c.produto_cod,c.descricao,c.grupo,c.classe,c.n,c.venda,c.margem,c.q,c.r,CASE WHEN c.n>0 AND c.classe<>'MP' THEN c.q*90/c.n END,c.alerta_calc,c.extra,c.pendente=1,(SELECT min(f.data_fim) FROM fonte f)
 FROM alertas c WHERE (p_alerta IS NULL OR p_alerta='Todos' OR c.alerta_calc=p_alerta) AND c.classe<>'MP'
 ORDER BY CASE WHEN p_alerta='Ruptura' THEN c.margem ELSE c.r END DESC NULLS LAST,c.produto_cod LIMIT p_limite;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_abc_sku_238(text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_abc_sku_238(text,text,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_abc_zacarini_238(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(curva text, skus bigint, venda_prevista numeric, margem_prevista numeric, estoque_custo numeric, dde_previsto numeric, excesso numeric, rupturas bigint, sem_giro bigint, data_abc date, custos_pendentes bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE loja_escolhida text;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 loja_escolhida:=CASE p_filial WHEN 'BDS' THEN 'Bandeirantes' WHEN 'CG' THEN 'Campo Grande' WHEN 'RIO' THEN 'Rio Verde' WHEN 'CX' THEN 'Coxim' WHEN 'PG' THEN 'Pedro Gomes' WHEN 'AN' THEN 'Anastácio' END;
 RETURN QUERY WITH fonte AS (
 SELECT a.* FROM painel.mv_abc_janelas a WHERE a.loja IN ('Bandeirantes','Campo Grande','Rio Verde','Pedro Gomes','Coxim','Anastácio')
 ), comparaveis AS (
 SELECT f.produto_cod,sum(f.qtde_90d)/nullif(sum(f.qtde_base_aa),0) crescimento FROM fonte f WHERE f.loja IN ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde') AND (p_filial IS NULL OR p_filial IN ('CX','AN') OR f.loja=loja_escolhida) GROUP BY f.produto_cod
 ), grupos AS (
 SELECT f.grupo_subgrupo,sum(f.qtde_90d)/nullif(sum(f.qtde_base_aa),0) crescimento FROM fonte f WHERE f.loja IN ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde') AND (p_filial IS NULL OR p_filial IN ('CX','AN') OR f.loja=loja_escolhida) GROUP BY f.grupo_subgrupo
 ), vendas AS (
 SELECT f.produto_cod,max(f.grupo_subgrupo) grupo,sum(f.qtde_90d) d,sum(f.venda_90d) e,sum(f.custo_90d) custo,sum(f.qtde_prox_aa) FILTER(WHERE f.loja<>'Anastácio') h,sum(f.qtde_90d) FILTER(WHERE f.loja='Anastácio') i,sum(f.qtde_prox_aa) qp,sum(f.venda_prox_aa) vp,sum(f.custo_prox_aa) cp,max(f.data_fim) fim FROM fonte f WHERE p_filial IS NULL OR f.loja=loja_escolhida GROUP BY f.produto_cod
 ), estoque AS (
 SELECT e.produto_cod,sum(e.qtde) q,sum(e.valor) r FROM painel.estoque e WHERE p_filial IS NULL OR e.filial=p_filial GROUP BY e.produto_cod
 ), custos AS (
 SELECT c.dimensao codigo,max(c.valor) custo_extra FROM public.compras_dashboard_config_237 c WHERE c.grupo='producao_referencia' AND c.codigo='producao_custo_extra_un_'||c.dimensao AND c.competencia IS NULL AND c.versao='2.3.7' AND c.situacao IN ('referencia','homologado') AND c.origem_aba='Produção Própria' AND c.valor>=0 GROUP BY c.dimensao
 ), universo AS (
 SELECT produto_cod FROM fonte UNION SELECT produto_cod FROM painel.estoque
 ), base AS (
 SELECT u.produto_cod,coalesce(p.grupo_subgrupo,v.grupo) grupo,coalesce(v.d,0) d,coalesce(v.e,0) e,coalesce(v.custo,0) custo,coalesce(v.h,0) h,coalesce(v.i,0) i,v.qp,v.vp,v.cp,coalesce(s.q,0) q,coalesce(s.r,0) r,coalesce(c.custo_extra,0) extra,CASE WHEN p.descricao ILIKE '%SO SAL%' AND coalesce(p.grupo_subgrupo,v.grupo) IN ('1.LINHA NUTRIÇÃO / MINERAL E PROTEICO','1.LINHA NUTRIÇÃO / NUCLEO E PREMIX','1.LINHA NUTRIÇÃO / RAÇÃO SÓ SAL') AND c.codigo IS NULL THEN 1 ELSE 0 END pendente,greatest(0,least(4,coalesce(k.crescimento,g.crescimento,1))) m
 FROM universo u LEFT JOIN vendas v USING(produto_cod) LEFT JOIN estoque s USING(produto_cod) LEFT JOIN painel.produtos p USING(produto_cod) LEFT JOIN comparaveis k USING(produto_cod) LEFT JOIN grupos g ON g.grupo_subgrupo=coalesce(p.grupo_subgrupo,v.grupo) LEFT JOIN custos c ON c.codigo=u.produto_cod
 ), previsto AS (
 SELECT b.*,b.m*b.h+b.i n FROM base b
 ), calc AS (
 SELECT v.*,v.n*CASE WHEN v.d>0 THEN v.e/v.d ELSE coalesce(v.vp/nullif(v.qp,0),0) END venda,
 v.n*(CASE WHEN v.d>0 THEN (v.e-v.custo)/v.d ELSE coalesce((v.vp-v.cp)/nullif(v.qp,0),0) END-v.extra) margem
 FROM previsto v
 ), acum AS (
 SELECT c.*,sum(CASE WHEN c.margem>0 AND c.grupo IS DISTINCT FROM '1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN c.margem ELSE 0 END) OVER(ORDER BY c.margem DESC RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) acumulado,
 sum(CASE WHEN c.margem>0 AND c.grupo IS DISTINCT FROM '1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN c.margem ELSE 0 END) OVER() total
 FROM calc c
 ), classificado AS (
 SELECT a.*,CASE WHEN a.grupo='1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN 'MP' WHEN a.margem<=0 OR a.total<=0 THEN 'C' WHEN a.acumulado/a.total<=0.8 THEN 'A' WHEN a.acumulado/a.total<=0.95 THEN 'B' ELSE 'C' END classe FROM acum a
 )
 SELECT c.classe,count(*),sum(c.venda),sum(c.margem),sum(c.r),CASE WHEN sum(c.venda-c.margem)>0 THEN sum(c.r)*90/sum(c.venda-c.margem) END,
 CASE WHEN c.classe='MP' THEN NULL ELSE coalesce(sum(c.r) FILTER(WHERE c.n>0 AND c.q*90/c.n>60),0) END,
 CASE WHEN c.classe='MP' THEN NULL ELSE count(*) FILTER(WHERE c.q<=0 AND c.n>0) END,
 CASE WHEN c.classe='MP' THEN NULL ELSE count(*) FILTER(WHERE c.q>0 AND c.n<=0) END,
 (SELECT min(f.data_fim) FROM fonte f),sum(c.pendente)::bigint FROM classificado c GROUP BY c.classe ORDER BY c.classe;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_abc_zacarini_238(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_abc_zacarini_238(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_dre_conferencia_siscom_238(p_mes date, p_filial text DEFAULT NULL::text)
 RETURNS TABLE(ordem integer, rubrica text, valor_siscom numeric, referencia_realizada numeric, diferenca numeric, registros bigint, fonte text, situacao text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '6s'
AS $function$
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_mes IS NULL OR p_mes<>date_trunc('month',p_mes)::date OR p_mes NOT BETWEEN date '2025-01-01' AND date '2035-12-01' OR (p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN')) THEN RAISE EXCEPTION 'Competencia ou filial invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY WITH v AS (
 SELECT s.linha,count(*) n,CASE WHEN count(*)=count(s.vda_bruta) THEN sum(s.vda_bruta) END venda,CASE WHEN count(*)=count(s.custo_liquido) THEN -sum(s.custo_liquido) END cmv
 FROM painel.mv_venda_dia_linha s WHERE s.visao='saida' AND s.data>=p_mes AND s.data<(p_mes+interval '1 month')::date AND (p_filial IS NULL OR s.filial=p_filial) GROUP BY s.linha
 ), d AS (
 SELECT CASE WHEN x.nivel1='2.DESPESAS' THEN CASE x.nivel2 WHEN '2.1.LOGISTICA' THEN 19 WHEN '2.2.PESSOAL' THEN 20 WHEN '2.3.ADMINISTRATIVO' THEN 21 WHEN '2.4.INDUSTRIAL' THEN 22 WHEN '2.5.TAXAS' THEN 23 WHEN '2.6.MARKETING' THEN 24 ELSE 40 END
 WHEN x.nivel1='3.DESPESAS FINANCEIRAS' THEN 28 WHEN x.nivel1='4.INVESTIMENTO' THEN 32 WHEN x.nivel1='1.IMPOSTOS' OR x.nivel1='7 TRIBUTOS E IMPOSTOS CUSTO ABATIMENTO' THEN 41 ELSE 42 END ord,
 x.valor,x.lancamentos
 FROM painel.v_despesas_mes x WHERE x.regime='competencia' AND x.mes=p_mes AND (p_filial IS NULL OR x.filial=p_filial)
 ), desp AS (
 SELECT d.ord,sum(d.lancamentos)::bigint n,CASE WHEN count(*)=count(d.valor) THEN sum(d.valor) END valor FROM d GROUP BY d.ord
 ), base AS (
 SELECT z.ord,z.nome,z.linha,z.campo,z.obs FROM (VALUES
 (8,'Venda de mercadorias · linhas 1–4',0,'venda','Não inclui serviços; compara com receita bruta consolidada'),
 (9,'Nutrição',1,'venda','Visão saída, mês civil'),
 (10,'Saúde',2,'venda','Visão saída, mês civil'),
 (11,'Outros',3,'venda','Visão saída, mês civil'),
 (12,'Pastagem',4,'venda','Visão saída, mês civil'),
 (13,'Receita sem classificação de linha',0,'sem_linha','Não presumir que linha zero seja serviço'),
 (16,'CMV líquido SISCOM · linhas 1–4',0,'cmv','Conferir custo contábil, frete, impostos e serviços'),
 (19,'Logística',0,'desp','Competência; conferir frete líquido e escopo grupo'),
 (20,'Pessoal',0,'desp','Bruto SISCOM; contém repasses e distribuição de lucros, não consolidar automaticamente'),
 (21,'Administrativo',0,'desp','Competência; conferir despesas de empresas auxiliares'),
 (22,'Industrial',0,'desp','Competência; conferir despesas de empresas auxiliares'),
 (23,'Taxas',0,'desp','Competência; conferir reclassificações'),
 (24,'Marketing',0,'desp','Competência; não pressupõe abatimento de VPC'),
 (28,'Despesas financeiras',0,'desp','Competência; juros e empréstimos devem ser reconciliados'),
 (32,'Investimentos',0,'desp','Competência; verificar capitalização'),
 (40,'Despesas nível 2 não mapeado',0,'desp','Revisar classificação'),
 (41,'Tributos registrados em despesas',0,'desp','Não somar aos impostos da venda sem conciliação'),
 (42,'Demais lançamentos fora do mapeamento',0,'desp','Inclui movimentos entre contas; não incorporar à DRE')) z(ord,nome,linha,campo,obs)
 ), dados AS (
 SELECT b.*,CASE WHEN b.campo='desp' THEN dd.valor WHEN b.campo='sem_linha' THEN (SELECT v.venda FROM v WHERE v.linha=0)
 WHEN b.campo='venda' AND b.linha>0 THEN (SELECT v.venda FROM v WHERE v.linha=b.linha)
 WHEN b.campo='venda' THEN (SELECT CASE WHEN count(*)=4 AND count(v.venda)=4 THEN sum(v.venda) END FROM v WHERE v.linha BETWEEN 1 AND 4)
 WHEN b.campo='cmv' THEN (SELECT CASE WHEN count(*)=4 AND count(v.cmv)=4 THEN sum(v.cmv) END FROM v WHERE v.linha BETWEEN 1 AND 4) END apurado,
 CASE WHEN b.campo='desp' THEN dd.n WHEN b.campo='sem_linha' THEN (SELECT v.n FROM v WHERE v.linha=0)
 WHEN b.linha>0 THEN (SELECT v.n FROM v WHERE v.linha=b.linha) ELSE (SELECT sum(v.n)::bigint FROM v WHERE v.linha BETWEEN 1 AND 4) END n
 FROM base b LEFT JOIN desp dd ON dd.ord=b.ord
 ), ref AS (
 SELECT r.ordem,r.realizado FROM public.fn_gestao_dre_ref_238(CASE WHEN p_mes BETWEEN date '2026-01-01' AND date '2026-09-01' THEN p_mes ELSE date '2026-01-01' END) r WHERE p_filial IS NULL AND p_mes BETWEEN date '2026-01-01' AND date '2026-09-01'
 )
 SELECT a.ord,a.nome,a.apurado,CASE WHEN a.campo<>'sem_linha' THEN r.realizado END,CASE WHEN a.campo<>'sem_linha' THEN a.apurado-r.realizado END,a.n,
 CASE WHEN a.campo='desp' THEN 'SISCOM despesas · competência' ELSE 'SISCOM vendas · saída · mês civil' END,
 CASE WHEN a.apurado IS NULL THEN 'Sem dado observado; '||a.obs ELSE a.obs END
 FROM dados a LEFT JOIN ref r ON r.ordem=a.ord ORDER BY a.ord;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_dre_conferencia_siscom_238(date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_dre_conferencia_siscom_238(date,text) TO authenticated;
