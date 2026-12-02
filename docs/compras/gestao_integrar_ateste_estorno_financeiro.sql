CREATE OR REPLACE FUNCTION public.fn_gestao_pedido_aprovar_financeiro(p_id bigint, p_motivo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '15s'
 SET lock_timeout TO '3s'
AS $function$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; q public.compras_cotacao_rascunhos%rowtype; i painel.gestao_pedido_interno%rowtype; l painel.gestao_otb_limite_certificado%rowtype; r bigint; h jsonb; v_teto numeric; v_aprovado timestamptz; v_count int; v_linhas jsonb; v_uso jsonb; v_parcelas jsonb; v_todas jsonb; v_cmv numeric; v_match int; v_pmp numeric; v_giro numeric; v_dias int[]; v_terms text; v_chegada date; n int; c bigint; v_revisao bigint;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles where id=(select auth.uid()) and role='master' and ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_id is null or p_motivo is null or length(trim(p_motivo)) not between 5 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 -- Serializa aprovações globais, inclusive em diferentes linhas e filiais.
 perform pg_advisory_xact_lock(74231002);
 select * into q from public.compras_cotacao_rascunhos where id=p_id and coalesce(tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação inexistente' using errcode='22023'; end if;
 select id into r from painel.gestao_pedido_reserva_financeira where cotacao_id=p_id;
 if found then if exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r) then raise exception 'Reserva estornada; crie outra cotação' using errcode='22023'; end if; return r; end if;
 select id into v_revisao from painel.gestao_pedido_revisoes where cotacao_id=p_id and estado='AGUARDANDO_VERBA' and id=(select max(id) from painel.gestao_pedido_revisoes where cotacao_id=p_id);
 select * into i from painel.gestao_pedido_interno where cotacao_id=p_id and revisao_id=v_revisao;
 if not found or exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id) then raise exception 'Pedido interno vigente e ainda não emitido obrigatório' using errcode='22023'; end if;
 h:=public.fn_otb_situacao_homologacao();
 if (h#>>'{caixa,caixa_oficial_conciliado}') is distinct from 'true' or coalesce((h#>>'{arquivos,divergentes}')::int,-1)<>0 or coalesce((h#>>'{arquivos,importados}')::int,0)<=0 or coalesce((h#>>'{arquivos,auditados}')::int,-1)<coalesce((h#>>'{arquivos,importados}')::int,0) or h->'pendencias' is distinct from '[]'::jsonb or coalesce((h#>>'{premissas,homologadas}')::int,0)<1 or coalesce((h#>>'{premissas,versoes_financeiras}')::int,0)<1 then raise exception 'Caixa, auditoria ou premissas não homologados' using errcode='P0001'; end if;
 select * into l from painel.gestao_otb_limite_certificado where data_base=d;
 if not found or l.competencia is distinct from i.competencia then raise exception 'Limites oficiais vigentes indisponíveis' using errcode='P0001'; end if;
 select count(distinct mes) into v_count from painel.v_alex_projecao_12m_homologada where mes between date_trunc('month',d)::date and (date_trunc('month',d)+interval '11 months')::date;
 if v_count<>12 then raise exception 'Horizonte oficial incompleto' using errcode='P0001'; end if;
 select count(*),min(teto_compras_oficial),max(aprovado_em) into v_count,v_teto,v_aprovado from painel.v_alex_projecao_12m_homologada where mes=l.competencia;
 if v_count<>1 or v_aprovado is distinct from l.projecao_aprovada_em or not painel.gestao_otb_validar_limites(l.linhas,l.semanas,d,l.primeira_data,v_teto) then raise exception 'Limites certificados inconsistentes ou desatualizados' using errcode='P0001'; end if;
 -- K26 + revalidação do cadastro atual; nenhum valor da interface é utilizado.
 if i.total is distinct from q.total or exists(select 1 from jsonb_to_recordset(i.itens) x(produto_codigo text,linha int,subgrupo text,valor numeric) where x.produto_codigo is null or x.valor is null or x.valor<0 or not exists(select 1 from painel.produtos p where p.produto_cod=x.produto_codigo and p.linha=x.linha and p.grupo_subgrupo=x.subgrupo)) then raise exception 'Cadastro ou valor divergente' using errcode='22023'; end if;
 -- K22: CMV futuro por SKU, não CMV histórico, sem custo de produção pendente.
 with itens as (select distinct produto_codigo,subgrupo from jsonb_to_recordset(i.itens) x(produto_codigo text,subgrupo text)), cmv as (select * from public.fn_compras_atendimento_cmv_2314(d,array(select produto_codigo from itens))) select count(*),sum(c.cmv_previsto_90d)/90 into v_match,v_cmv from itens a join cmv c on c.produto_codigo=a.produto_codigo and c.grupo_subgrupo=a.subgrupo where c.custo_producao_pendente=false and c.cmv_previsto_90d>=0;
 if v_match<>(select count(*) from (select distinct produto_codigo,subgrupo from jsonb_to_recordset(i.itens) x(produto_codigo text,subgrupo text)) t) or v_cmv is null or v_cmv<=0 then raise exception 'K22: CMV previsto incompleto' using errcode='22023'; end if;
 -- Condições de pagamento iguais em todos os itens; aceitar forma canônica
 -- em dias, ent, e 10x. Não inferir prazo quando o dado estiver ausente.
 select min(trim(x->>'condicao_pagamento')),min((x->>'chegada_prevista')::date) into v_terms,v_chegada from jsonb_array_elements(q.itens) x;
 if v_chegada is null or v_chegada<d or (select count(distinct trim(x->>'condicao_pagamento')) from jsonb_array_elements(q.itens) x)<>1 or (select count(distinct x->>'chegada_prevista') from jsonb_array_elements(q.itens) x)<>1 or exists(select 1 from jsonb_array_elements(q.itens) x where nullif(trim(x->>'condicao_pagamento'),'') is null or nullif(trim(x->>'chegada_prevista'),'') is null) then raise exception 'Conferir condição e data de entrega' using errcode='22023'; end if;
 if lower(v_terms)~'^10[[:space:]]*x$' then v_dias:=array[30,60,90,120,150,180,210,240,270,300];
 elsif lower(v_terms)~'^(ent|[0-9]{1,4})([[:space:]]*[/,;-][[:space:]]*(ent|[0-9]{1,4})){0,9}$' then select array_agg(case when trim(t)='ent' then 0 else trim(t)::int end order by ord) into v_dias from regexp_split_to_table(lower(v_terms),'[/,;-]') with ordinality x(t,ord);
 else raise exception 'Condição inválida: informe prazos em dias, ex. 30/60' using errcode='22023'; end if;
 n:=cardinality(v_dias); c:=round(i.total*100)::bigint; v_giro:=i.total/v_cmv; select avg(x) into v_pmp from unnest(v_dias) x;
 if v_pmp<v_giro then raise exception 'K22: PMP inferior ao giro' using errcode='22023'; end if;
 select jsonb_agg(jsonb_build_object('data',v_chegada+t,'valor',((c/n)+case when ord<=c%n then 1 else 0 end)::numeric/100) order by ord) into v_parcelas from unnest(v_dias) with ordinality x(t,ord);
 if exists(select 1 from jsonb_to_recordset(v_parcelas) p(data date,valor numeric) where p.data<l.primeira_data or p.data>d+181) then raise exception 'K23/K24: vencimento fora da janela liberada' using errcode='22023'; end if;
 select jsonb_agg(jsonb_build_object('linha',linha,'valor',valor)) into v_linhas from (select linha,sum(valor) valor from jsonb_to_recordset(i.itens) x(linha int,valor numeric) group by linha) t;
 select coalesce(jsonb_agg(x),'[]'::jsonb) into v_uso from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.linhas) x where a.competencia=i.competencia and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id);
 select coalesce(jsonb_agg(x),'[]'::jsonb)||v_parcelas into v_todas from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.parcelas) x where not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id);
 if not painel.gestao_otb_reserva_cabe(l.linhas,v_uso,v_linhas,l.semanas,v_todas,d) then raise exception 'K24/K25: saldo insuficiente no caixa ou na verba por linha' using errcode='22023'; end if;
 insert into painel.gestao_pedido_reserva_financeira(pedido_interno_id,cotacao_id,limite_id,competencia,total,linhas,parcelas,dias_pmp,dias_giro,motivo,aprovado_por) values(i.id,q.id,l.id,i.competencia,i.total,v_linhas,v_parcelas,v_pmp,v_giro,trim(p_motivo),(select auth.uid())) returning id into r;
 return r;
end $function$;
CREATE OR REPLACE FUNCTION public.fn_gestao_pedido_financeiro_status(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; r painel.gestao_pedido_reserva_financeira%rowtype; h jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles where id=(select auth.uid()) and role='master' and ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 select * into r from painel.gestao_pedido_reserva_financeira where cotacao_id=p_id;
 h:=public.fn_otb_situacao_homologacao();
 return jsonb_build_object('reserva',case when r.id is not null then jsonb_build_object('id',r.id,'total',r.total,'aprovado_em',r.aprovado_em,'estornada',exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r.id),'linhas',r.linhas,'parcelas',r.parcelas) else null end,
 'caixa',coalesce((h#>>'{caixa,caixa_oficial_conciliado}')::boolean,false),
 'projecao',coalesce((h#>>'{projecao,horizonte_completo}')::boolean,false),
 'limite',exists(select 1 from painel.gestao_otb_limite_certificado where data_base=d));
end $function$;
CREATE OR REPLACE FUNCTION public.fn_otb_situacao_homologacao()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
DECLARE v_payload jsonb; v_ateste jsonb;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.role='master' AND p.ativo
 ) THEN
   RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_build_object(
  'data_base',(now() AT TIME ZONE 'America/Campo_Grande')::date,
  'caixa',(SELECT jsonb_build_object(
    'contas',contas_cadastradas,'saldos',contas_com_saldo,
    'conciliadas',contas_conciliadas,'faltando_extrato',contas_sem_extrato,
    'caixa_oficial_conciliado',caixa_oficial_conciliado,
    'saldo_operacional_parcial',saldo_parcial_conhecido_siscom)
    FROM painel.v_sosal_caixa_operacional_resumo),
  'arquivos',(SELECT jsonb_build_object(
     'importados',(SELECT count(*) FROM painel.alex_extratos_importacoes),
     'auditados',(SELECT count(*) FROM painel.sosal_extratos_auditoria_interna WHERE resultado='CONFERE'),
     'divergentes',(SELECT count(*) FROM painel.sosal_extratos_auditoria_interna WHERE resultado='DIVERGENTE'),
     'cargas_anteriores_sem_ateste',(SELECT count(*) FROM painel.v_sosal_pendencias_caixa WHERE tipo_pendencia='CARGA_ANTIGA'),
     'reenvios_sem_movimento_informado',(SELECT count(*) FROM painel.sosal_extratos_sem_novos_movimentos_informados WHERE data_confirmacao=(now() AT TIME ZONE 'America/Campo_Grande')::date)
   )),
  'premissas',(SELECT jsonb_build_object(
     'referencias',(SELECT count(*) FROM public.compras_dashboard_config_237 WHERE situacao='referencia'),
     'homologadas',(SELECT count(*) FROM public.compras_dashboard_config_237 WHERE situacao='homologado'),
     'versoes_financeiras',(SELECT count(*) FROM public.otb_premissas_financeiras_12m)
   )),
  'projecao',(SELECT jsonb_build_object(
     'linhas_homologadas',(SELECT count(*) FROM painel.v_alex_projecao_12m_homologada),
     'rascunhos_12m',(SELECT count(*) FROM public.otb_projecoes_rascunhos_12m),
     'horizonte_completo',(SELECT count(*)>=12 FROM painel.v_alex_projecao_12m_homologada)
   )),
  'pendencias',(SELECT COALESCE(jsonb_agg(
       jsonb_build_object('tipo',tipo_pendencia,'conta',numero_conta,'descricao',descricao)
       ORDER BY tipo_pendencia,numero_conta),'[]'::jsonb)
     FROM painel.v_sosal_pendencias_caixa),
  'teto_otb_autorizado',FALSE,
  'ressalva','Todos os dados são operacionais/preliminares até conciliação bancária e homologação explícita de premissas, Projeção 12M, DDE e matéria-prima.'
 ) INTO v_payload;
 v_ateste:=public.fn_gestao_caixa_atual_status();
 IF (v_ateste->>'certificado')::boolean THEN
 v_payload:=jsonb_set(v_payload,'{caixa,caixa_oficial_conciliado}','true'::jsonb);
 v_payload:=jsonb_set(v_payload,'{caixa,conciliadas}',v_ateste->'confirmadas');
 v_payload:=jsonb_set(v_payload,'{pendencias}',coalesce((select jsonb_agg(x) from jsonb_array_elements(v_payload->'pendencias') x where x->>'tipo' not in ('CARGA_ANTIGA','CONCILIACAO_BANCARIA_PENDENTE')),'[]'::jsonb));
 END IF;
 RETURN v_payload||jsonb_build_object('ateste_atual',v_ateste-'registros');
END;
$function$;
