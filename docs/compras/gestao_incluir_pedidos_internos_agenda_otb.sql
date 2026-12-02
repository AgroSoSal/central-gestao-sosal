-- Agenda de planejamento sem confirmação adicional. Mantém totais da carteira SISCOM e inclui parcelas internas não vinculadas.
set local lock_timeout='1s';
CREATE OR REPLACE FUNCTION public.fn_otb_pedidos_vencimentos_238(p_inicio date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE v_result jsonb;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid())
   AND p.role='master' AND p.ativo
 ) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_inicio IS NULL OR p_inicio<date '2025-01-01'
   OR p_inicio>(now() AT TIME ZONE 'America/Campo_Grande')::date+1
 THEN RAISE EXCEPTION 'Data-base inválida' USING ERRCODE='22023'; END IF;
 WITH carteira AS (
  SELECT a.loja,a.pedido,a.produto_codigo,a.data_pedido,
    a.condicao_pagamento,a.parcelas_dias,a.data_vencimento_fixa,a.situacao_recebimento,
    coalesce(a.valor_pendente,0)::numeric valor_pendente,
    f.previsao_entrega,
    COALESCE(f.previsao_entrega,
       GREATEST(coalesce(a.data_pedido,p_inicio),p_inicio)+7) AS data_chegada,
    COALESCE(NULLIF(btrim(d.decisao),''),a.decisao,'Aprovado') AS decisao
  FROM painel.v_alex_pedidos_em_aberto a
  LEFT JOIN public.compras_pedido_followups f
    ON (f.loja,f.pedido,f.produto_codigo)=(a.loja,a.pedido,a.produto_codigo)
  LEFT JOIN public.compras_pedido_decisoes d
    ON (d.loja,d.pedido,d.produto_codigo)=(a.loja,a.pedido,a.produto_codigo)
  WHERE a.valor_pendente>0 AND lower(btrim(coalesce(nullif(d.decisao,''),a.decisao,'Aprovado')))
   NOT IN ('segurar','cancelar','já pago','ja pago')
 ),
 terms AS (
  SELECT c.*,
   CASE WHEN upper(btrim(coalesce(c.condicao_pagamento,''))) IN ('BONIFICAÇÃO','BONIFICACAO','GARANTIA')
            THEN ARRAY[]::integer[]
           WHEN c.data_vencimento_fixa IS NOT NULL THEN ARRAY[0]::integer[]
           WHEN coalesce(c.condicao_pagamento,'') ~ '^[[:space:]]*[0-9]{1,3}([/;-][[:space:]]*[0-9]{1,3}){0,9}[[:space:]]*$'
       AND array_length(t.raw_days,1) BETWEEN 1 AND 10
       AND NOT EXISTS (SELECT 1 FROM unnest(t.raw_days) AS d(n) WHERE n>365)
      THEN t.raw_days
     WHEN array_length(c.parcelas_dias,1) BETWEEN 1 AND 10
          AND NOT EXISTS (SELECT 1 FROM unnest(c.parcelas_dias) AS d(n) WHERE n < 0 OR n > 365)
     THEN c.parcelas_dias ELSE ARRAY[30]::integer[] END AS dias,
   (c.condicao_pagamento IS NULL OR btrim(c.condicao_pagamento)='' OR
    (c.data_vencimento_fixa IS NULL
     AND upper(btrim(coalesce(c.condicao_pagamento,''))) NOT IN ('BONIFICAÇÃO','BONIFICACAO','GARANTIA')
     AND c.condicao_pagamento !~ '^[[:space:]]*[0-9]{1,3}([/;-][[:space:]]*[0-9]{1,3}){0,9}[[:space:]]*$'
     AND c.condicao_pagamento !~* '^[0-9]{1,3}d$')) AS condicao_revisar
  FROM carteira c
  LEFT JOIN LATERAL (
   SELECT array_agg((z.a)[1]::integer ORDER BY z.nr) AS raw_days
   FROM regexp_matches(coalesce(c.condicao_pagamento,''),'[0-9]+','g') WITH ORDINALITY AS z(a,nr)
  ) t ON true
 ),
 parcelas AS (
  SELECT t.loja,t.pedido,t.produto_codigo,t.data_chegada,
   coalesce(t.data_vencimento_fixa,(t.data_chegada + d.dia)::date) vencimento,
   (t.valor_pendente / greatest(1,array_length(t.dias,1)))::numeric valor,
   t.previsao_entrega IS NULL AS chegada_estimada,
   t.condicao_revisar
  FROM terms t
  CROSS JOIN LATERAL unnest(t.dias) AS d(dia)
 ),
 internos AS (
  SELECT i.id,i.total,a.termo,a.chegada,a.uniforme
  FROM painel.gestao_pedido_interno i
  JOIN public.compras_cotacao_rascunhos q ON q.id=i.cotacao_id
  JOIN LATERAL(SELECT r.id,r.estado FROM painel.gestao_pedido_revisoes r WHERE r.cotacao_id=i.cotacao_id ORDER BY r.id DESC LIMIT 1) rev
    ON rev.id=i.revisao_id AND rev.estado='AGUARDANDO_VERBA'
  CROSS JOIN LATERAL(
   SELECT min(lower(btrim(x->>'condicao_pagamento'))) termo,min(x->>'chegada_prevista') chegada,
    count(*)=count(nullif(btrim(x->>'condicao_pagamento'),'')) AND count(*)=count(nullif(x->>'chegada_prevista',''))
    AND count(DISTINCT lower(btrim(x->>'condicao_pagamento')))=1 AND count(DISTINCT x->>'chegada_prevista')=1 uniforme
   FROM jsonb_array_elements(q.itens) x
  ) a
  WHERE i.total>0 AND NOT EXISTS(SELECT 1 FROM painel.gestao_cotacao_pedido_siscom v WHERE v.cotacao_id=i.cotacao_id)
 ),
 internos_prazos AS (
  SELECT i.*,
   CASE WHEN uniforme AND chegada ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' AND pg_input_is_valid(chegada,'date') THEN chegada::date ELSE NULL END data_chegada,
   CASE WHEN NOT uniforme THEN NULL::integer[]
    WHEN termo ~ '^10[[:space:]]*x$' THEN ARRAY[30,60,90,120,150,180,210,240,270,300]
    WHEN termo ~ '^(ent|[0-9]{1,4}[[:space:]]*(d|dias?)?[.]?)([[:space:]]*[/,;-][[:space:]]*(ent|[0-9]{1,4}[[:space:]]*(d|dias?)?[.]?)){0,9}$'
      THEN (SELECT array_agg(CASE WHEN btrim(t)='ent' THEN 0 ELSE substring(t FROM '[0-9]{1,4}')::integer END ORDER BY ord) FROM regexp_split_to_table(termo,'[/,;-]') WITH ORDINALITY z(t,ord))
    WHEN termo IN ('bonificação','bonificacao','garantia','amostra grátis','amostra gratis','amostra gratuita') THEN ARRAY[]::integer[]
    WHEN termo ~ '^((pagamento|pago) (no|em) )?cart(ã|a)o( de cr(é|e)dito)?$' THEN ARRAY[30]
    ELSE NULL::integer[] END dias
  FROM internos i
 ),
 internos_efetivos AS (
  SELECT i.*,CASE WHEN cardinality(dias)=0 THEN ARRAY[]::integer[] WHEN data_chegada IS NULL OR dias IS NULL THEN ARRAY[0] ELSE dias END dias_efetivos
  FROM internos_prazos i
 ),
 internos_parcelas AS (
  SELECT CASE WHEN i.data_chegada IS NULL OR i.dias IS NULL THEN p_inicio ELSE greatest(p_inicio,i.data_chegada+d.dia) END vencimento,
   ((round(i.total*100)::bigint/greatest(1,cardinality(i.dias_efetivos))) +
    CASE WHEN d.ord<=round(i.total*100)::bigint%greatest(1,cardinality(i.dias_efetivos)) THEN 1 ELSE 0 END)::numeric/100 valor
  FROM internos_efetivos i
  CROSS JOIN LATERAL unnest(i.dias_efetivos) WITH ORDINALITY d(dia,ord)
 ),
 parcelas_planejamento AS (
  SELECT vencimento,valor FROM parcelas
  UNION ALL SELECT vencimento,valor FROM internos_parcelas
 ),
 semanas AS (
  SELECT (p_inicio+g.n*7)::date inicio,(p_inicio+g.n*7+6)::date fim
  FROM generate_series(0,25) g(n)
 ),
 meses AS (
  SELECT (date_trunc('month',p_inicio)::date + g.n*interval '1 month')::date mes
  FROM generate_series(0,11) g(n)
 ),
 mensal AS (
  SELECT m.mes,coalesce(round(sum(p.valor),2),0) AS valor,
    count(p.vencimento)::integer AS parcelas
  FROM meses m
  LEFT JOIN parcelas_planejamento p ON p.vencimento>=m.mes AND p.vencimento<(m.mes+interval '1 month')
  GROUP BY m.mes
 ),
 semanal AS (
  SELECT s.inicio,s.fim,coalesce(round(sum(p.valor),2),0) AS valor,
    count(p.vencimento)::integer AS parcelas
  FROM semanas s
  LEFT JOIN parcelas_planejamento p ON p.vencimento>=s.inicio AND p.vencimento<=s.fim
  GROUP BY s.inicio,s.fim
 )
 SELECT jsonb_build_object(
  'source','Pedidos de Compra!P:AK; B6=7, B7=30; pendências atuais do Supabase',
  'base',p_inicio,'defaultArrivalDays',7,'defaultTermsDays',30,
  'authorizesPurchases',false,
  'itemCount',(SELECT count(*) FROM terms),
  'pendingValue',(SELECT coalesce(round(sum(valor_pendente),2),0) FROM terms),
  'assumedArrivalItems',(SELECT count(*) FROM terms WHERE previsao_entrega IS NULL),
  'explicitArrivalItems',(SELECT count(*) FROM terms WHERE previsao_entrega IS NOT NULL),
  'termsToReview',(SELECT count(*) FROM terms WHERE condicao_revisar),
  'internalOrderCount',(SELECT count(*) FROM internos),
  'internalPendingValue',(SELECT coalesce(sum(total),0) FROM internos),
  'internalTermsToReview',(SELECT count(*) FROM internos_prazos WHERE dias IS NULL OR data_chegada IS NULL),
  'bonificationItems',(SELECT count(*) FROM terms WHERE cardinality(dias)=0),
  'bonificationValue',(SELECT coalesce(round(sum(valor_pendente),2),0) FROM terms WHERE cardinality(dias)=0),
  'fixedDueDateItems',(SELECT count(*) FROM terms WHERE data_vencimento_fixa IS NOT NULL),
  'months',(SELECT jsonb_agg(jsonb_build_object('month',mes,'amount',valor,'installments',parcelas)
    ORDER BY mes) FROM mensal),
  'weeks',(SELECT jsonb_agg(jsonb_build_object('start',inicio,'end',fim,'amount',valor,'installments',parcelas)
    ORDER BY inicio) FROM semanal),
  'notes',jsonb_build_array(
    'Pedidos internos vigentes ainda não vinculados também comprometem os vencimentos; valores sem data/condição válida são reservados integralmente na data-base. Totais itemCount/pendingValue se referem à carteira SISCOM.',
    'Calendário indicativo apenas: pedidos históricos abertos são vencidos com previsão padrão de 7 dias se não houver data individual informada.',
    'Os vencimentos de títulos já registrados no contas a pagar não são deduplicados contra pedidos; NÃO somar este calendário ao caixa sem conciliação.',
    'Bonificação e garantia não geram títulos a pagar. Datas fixas são respeitadas. Outros prazos ambíguos usam 30 dias e permanecem marcados para revisão.'
  )
 ) INTO v_result;
 RETURN v_result;
END $function$
;
