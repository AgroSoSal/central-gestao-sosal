-- Limites homologados, sem valores fictícios.
create table painel.gestao_otb_limite_certificado (
 id bigint generated always as identity primary key,data_base date not null unique,competencia date not null,projecao_aprovada_em timestamptz not null,linhas jsonb not null,semanas jsonb not null,primeira_data date not null,evidencia text not null check(length(trim(evidencia)) between 10 and 500),aprovado_por uuid not null references public.profiles(id),aprovado_em timestamptz not null default now(),check(competencia=(date_trunc('month',data_base)+interval '1 month')::date),check(jsonb_typeof(linhas)='array' and jsonb_array_length(linhas)=4),check(jsonb_typeof(semanas)='array' and jsonb_array_length(semanas)=26)
);
alter table painel.gestao_otb_limite_certificado enable row level security;
revoke all on painel.gestao_otb_limite_certificado from public,anon,authenticated;
create table painel.gestao_pedido_reserva_financeira (
 id bigint generated always as identity primary key,pedido_interno_id bigint not null unique references painel.gestao_pedido_interno(id),cotacao_id bigint not null unique references public.compras_cotacao_rascunhos(id),limite_id bigint not null references painel.gestao_otb_limite_certificado(id),competencia date not null,total numeric(18,2) not null check(total>0),linhas jsonb not null,parcelas jsonb not null,dias_pmp numeric not null,dias_giro numeric not null,motivo text not null check(length(trim(motivo)) between 5 and 500),aprovado_por uuid not null,aprovado_em timestamptz not null default now()
);
alter table painel.gestao_pedido_reserva_financeira enable row level security;
revoke all on painel.gestao_pedido_reserva_financeira from public,anon,authenticated;
create index on painel.gestao_pedido_reserva_financeira(competencia);
CREATE OR REPLACE FUNCTION painel.gestao_otb_reserva_cabe(p_limites jsonb, p_uso jsonb, p_novo jsonb, p_semanas jsonb, p_parcelas jsonb, p_base date)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select not exists(
 select 1 from jsonb_to_recordset(p_novo) n(linha int,valor numeric)
 left join jsonb_to_recordset(p_limites) l(linha int,saldo numeric) using(linha)
 left join (select linha,sum(valor) valor from jsonb_to_recordset(p_uso) u(linha int,valor numeric) group by linha) u using(linha)
 where l.saldo is null or n.valor+coalesce(u.valor,0)>l.saldo)
 and not exists(select 1 from jsonb_to_recordset(p_parcelas) p(data date,valor numeric) where p.data is null or p.valor is null or p.valor<0 or p.data>p_base+181)
 and not exists(select 1 from jsonb_to_recordset(p_semanas) w(data date,limite numeric)
 where (select coalesce(sum(p.valor),0) from jsonb_to_recordset(p_parcelas) p(data date,valor numeric) where p.data<=w.data+6)>w.limite)
$function$

revoke all on function painel.gestao_otb_reserva_cabe(jsonb,jsonb,jsonb,jsonb,jsonb,date) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION painel.gestao_otb_validar_limites(p_linhas jsonb, p_semanas jsonb, p_base date, p_primeira date, p_teto numeric)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
 if p_base is null or p_primeira is null or p_teto is null or p_teto<0 or p_primeira<p_base or p_primeira>p_base+181 or jsonb_typeof(p_linhas) is distinct from 'array' or jsonb_typeof(p_semanas) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_linhas)<>4 or jsonb_array_length(p_semanas)<>26 then return false; end if;
 if exists(select 1 from jsonb_to_recordset(p_linhas) x(linha int,saldo numeric) where linha is null or linha not between 1 and 4 or saldo is null or saldo<0 or saldo>1e12 or saldo<>round(saldo,2)) or (select count(distinct linha) from jsonb_to_recordset(p_linhas) x(linha int,saldo numeric))<>4 or (select sum(saldo) from jsonb_to_recordset(p_linhas) x(linha int,saldo numeric))>floor(p_teto*90)/100 then return false; end if;
 if exists(select 1 from (select x.data,x.limite,x.ord,lag(x.limite) over(order by x.ord) anterior from rows from(jsonb_to_recordset(p_semanas) as (data date,limite numeric)) with ordinality as x(data,limite,ord)) w where w.data is distinct from p_base+(w.ord::int-1)*7 or w.limite is null or w.limite<0 or w.limite>1e12 or w.limite<>round(w.limite,2) or w.limite<w.anterior) then return false; end if;
 return true;
exception when data_exception then return false;
end $function$

revoke all on function painel.gestao_otb_validar_limites(jsonb,jsonb,date,date,numeric) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION painel.gestao_pedido_proteger_reserva()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from painel.gestao_pedido_reserva_financeira where cotacao_id=new.cotacao_id) then raise exception 'Pedido com reserva financeira: exige estorno financeiro formal' using errcode='22023'; end if;
 return new;
end $function$

revoke all on function painel.gestao_pedido_proteger_reserva() from public,anon,authenticated;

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
 if found then return r; end if;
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
 select coalesce(jsonb_agg(x),'[]'::jsonb) into v_uso from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.linhas) x where a.competencia=i.competencia;
 select coalesce(jsonb_agg(x),'[]'::jsonb)||v_parcelas into v_todas from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.parcelas) x ;
 if not painel.gestao_otb_reserva_cabe(l.linhas,v_uso,v_linhas,l.semanas,v_todas,d) then raise exception 'K24/K25: saldo insuficiente no caixa ou na verba por linha' using errcode='22023'; end if;
 insert into painel.gestao_pedido_reserva_financeira(pedido_interno_id,cotacao_id,limite_id,competencia,total,linhas,parcelas,dias_pmp,dias_giro,motivo,aprovado_por) values(i.id,q.id,l.id,i.competencia,i.total,v_linhas,v_parcelas,v_pmp,v_giro,trim(p_motivo),(select auth.uid())) returning id into r;
 return r;
end $function$

revoke all on function public.fn_gestao_pedido_aprovar_financeiro(bigint,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_aprovar_financeiro(bigint,text) to authenticated;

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
 return jsonb_build_object('reserva',case when r.id is not null then jsonb_build_object('id',r.id,'total',r.total,'aprovado_em',r.aprovado_em,'linhas',r.linhas,'parcelas',r.parcelas) else null end,
 'caixa',coalesce((h#>>'{caixa,caixa_oficial_conciliado}')::boolean,false),
 'projecao',coalesce((h#>>'{projecao,horizonte_completo}')::boolean,false),
 'limite',exists(select 1 from painel.gestao_otb_limite_certificado where data_base=d));
end $function$

revoke all on function public.fn_gestao_pedido_financeiro_status(bigint) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_financeiro_status(bigint) to authenticated;
create trigger gestao_pedido_proteger_reserva before insert on painel.gestao_pedido_revisoes for each row execute function painel.gestao_pedido_proteger_reserva();
