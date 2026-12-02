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
 h:=public.fn_gestao_otb_certificado_atual();
 if h is null or h->>'vigente' is distinct from 'true' then raise exception 'Caixa atual ou homologação da OTB indisponível' using errcode='P0001'; end if;
 select * into l from painel.gestao_otb_limite_certificado where id=(h->>'id')::bigint;
 if not found or l.competencia is distinct from i.competencia then raise exception 'Limite vigente de outra competência' using errcode='P0001'; end if;
 v_teto:=(h->'tetos_3m'->0->>'teto')::numeric;
 if not painel.gestao_otb_validar_projecao(d,h->'projecao',h->'tetos_3m') or not painel.gestao_otb_validar_limites(l.linhas,l.semanas,d,l.primeira_data,v_teto) then raise exception 'Homologação inconsistente' using errcode='P0001'; end if;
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
 select coalesce(jsonb_agg(x),'[]'::jsonb)||v_parcelas into v_todas from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.parcelas) x where not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id) and not exists(select 1 from painel.gestao_reserva_baixa b where b.reserva_id=a.id and (b.registrado_em at time zone 'America/Campo_Grande')::date<d);
 if not painel.gestao_otb_reserva_cabe(l.linhas,v_uso,v_linhas,l.semanas,v_todas,d) then raise exception 'K24/K25: saldo insuficiente no caixa ou na verba por linha' using errcode='22023'; end if;
 insert into painel.gestao_pedido_reserva_financeira(pedido_interno_id,cotacao_id,limite_id,competencia,total,linhas,parcelas,dias_pmp,dias_giro,motivo,aprovado_por) values(i.id,q.id,l.id,i.competencia,i.total,v_linhas,v_parcelas,v_pmp,v_giro,trim(p_motivo),(select auth.uid())) returning id into r;
 return r;
end $function$
