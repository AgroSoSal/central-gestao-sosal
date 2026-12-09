-- Mesma regra de vencimentos da agenda fn_otb_pedidos_vencimentos_238; este RPC preserva a origem e comprova a composição. Não altera a agenda.
set local lock_timeout = '1s';

create function public.fn_compras_evidencia_vencimentos(p_inicio date)
returns jsonb
language plpgsql stable security definer
set search_path to ''
set statement_timeout to '7s'
as $$
declare
  v_uid uuid := auth.uid();
  v_acesso jsonb;
  v_result jsonb;
  v_hoje date := (now() at time zone 'America/Campo_Grande')::date;
begin
  if v_uid is null then
    raise exception 'Acesso gerencial obrigatório' using errcode='42501';
  end if;
  v_acesso := public.erp_acesso_estado();
  if (v_acesso->'master') is distinct from 'true'::jsonb
    or (
      (v_acesso->'admin_usuarios') is distinct from 'true'::jsonb
      and not exists (select 1 from auth.users u where u.id=v_uid
                      and u.raw_app_meta_data->>'compras_role'='gerencial')
    ) then
    raise exception 'Acesso gerencial obrigatório' using errcode='42501';
  end if;

  if p_inicio is null or p_inicio <> date_trunc('month',p_inicio)::date
     or p_inicio < v_hoje - interval '12 months' or p_inicio > v_hoje + interval '12 months' then
    raise exception 'Competência inválida' using errcode='22023';
  end if;

 WITH carteira AS (
  SELECT a.loja,a.pedido,a.produto_codigo,a.data_pedido,
    a.condicao_pagamento,a.parcelas_dias,a.data_vencimento_fixa,a.situacao_recebimento,
    coalesce(a.valor_pendente,0)::numeric valor_pendente,
    f.previsao_entrega,
    COALESCE(f.previsao_entrega,
       GREATEST(coalesce(a.data_pedido,v_hoje),v_hoje)+7) AS data_chegada,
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
   (t.data_vencimento_fixa IS NULL AND (t.previsao_entrega IS NULL OR t.condicao_revisar)) AS estimado,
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
  SELECT i.id, (i.data_chegada IS NULL OR i.dias IS NULL) AS estimado,
   CASE WHEN i.data_chegada IS NULL OR i.dias IS NULL THEN v_hoje ELSE greatest(v_hoje,i.data_chegada+d.dia) END vencimento,
   ((round(i.total*100)::bigint/greatest(1,cardinality(i.dias_efetivos))) +
    CASE WHEN d.ord<=round(i.total*100)::bigint%greatest(1,cardinality(i.dias_efetivos)) THEN 1 ELSE 0 END)::numeric/100 valor
  FROM internos_efetivos i
  CROSS JOIN LATERAL unnest(i.dias_efetivos) WITH ORDINALITY d(dia,ord)
 ),
 origem_parcelas as (
   select vencimento, 'siscom'::text as origem, loja::text as filial, pedido::text as pedido, valor, estimado
   from parcelas
   union all
   select vencimento, 'web', null::text, id::text, valor, estimado from internos_parcelas
 ), por_pedido as (
   select date_trunc('month',vencimento)::date as mes,origem,filial,pedido,
          sum(valor) as valor,count(*) as parcelas,bool_or(estimado) as estimado
   from origem_parcelas
   where vencimento>=p_inicio and vencimento<p_inicio+interval '3 months'
   group by 1,2,3,4
 ), por_origem as (
   select mes,origem,round(sum(valor),2) as valor,count(*) as pedidos,sum(parcelas) as parcelas,
          count(*) filter(where estimado) as pedidos_estimados
   from por_pedido group by mes,origem
 ), meses as (
   select (p_inicio+n*interval '1 month')::date as mes from generate_series(0,2) g(n)
 ), fonte as (
   select max(s.ultima_atualizacao) as atualizada_em from painel.alex_pedidos_em_aberto_estado s
 )
 select jsonb_build_object('siscom_atualizado_em',f.atualizada_em,'rows',
   (select jsonb_agg(jsonb_build_object('competencia',m.mes,
     'siscom',case when f.atualizada_em is not null then coalesce(s.valor,0) end,
     'web',coalesce(w.valor,0),
     'siscom_count',case when f.atualizada_em is not null then coalesce(s.pedidos,0) end,
     'web_count',coalesce(w.pedidos,0),
     'siscom_installments',case when f.atualizada_em is not null then coalesce(s.parcelas,0) end,
     'web_installments',coalesce(w.parcelas,0),
     'siscom_estimated',case when f.atualizada_em is not null then coalesce(s.pedidos_estimados,0) end,
     'web_estimated',coalesce(w.pedidos_estimados,0),
     'siscom_refs',case when f.atualizada_em is not null then coalesce((
       select jsonb_agg(jsonb_build_object('id',q.pedido,'filial',q.filial,'valor',round(q.valor,2)) order by q.valor desc,q.filial,q.pedido)
       from (select * from por_pedido b where b.mes=m.mes and b.origem='siscom' and b.pedido is not null
         order by b.valor desc,b.filial,b.pedido limit 3) q
     ),'[]'::jsonb) end,
     'web_refs',coalesce((
       select jsonb_agg(jsonb_build_object('id',q.pedido,'valor',round(q.valor,2)) order by q.valor desc,q.pedido)
       from (select * from por_pedido b where b.mes=m.mes and b.origem='web' and b.pedido is not null
         order by b.valor desc,b.pedido limit 3) q
     ),'[]'::jsonb))
     order by m.mes)
    from meses m left join por_origem s on s.mes=m.mes and s.origem='siscom'
    left join por_origem w on w.mes=m.mes and w.origem='web'))
 into v_result from fonte f;

 return v_result;
end $$;

revoke all on function public.fn_compras_evidencia_vencimentos(date) from public,anon,authenticated;
grant execute on function public.fn_compras_evidencia_vencimentos(date) to authenticated;
