-- Aprovação explícita de um cálculo de 12 meses, com teto de compra
-- apenas nas três competências efetivamente calculadas.
create table painel.gestao_otb_homologacao_calculo (
 limite_id bigint primary key references painel.gestao_otb_limite_certificado(id),
 projecao jsonb not null check(jsonb_typeof(projecao)='array' and jsonb_array_length(projecao)=12),
 tetos_3m jsonb not null check(jsonb_typeof(tetos_3m)='array' and jsonb_array_length(tetos_3m)=3),
 saldo_abertura numeric(18,2) not null,
 piso_caixa numeric(18,2) not null check(piso_caixa>=1000000),
 origem text not null check(origem='MOTOR_ZACARINI_2314'),
 assinatura_caixa text not null,
 ressalvas jsonb not null,
 aprovado_em timestamptz not null
);
alter table painel.gestao_otb_homologacao_calculo enable row level security;
revoke all on painel.gestao_otb_homologacao_calculo from public,anon,authenticated;
create function painel.gestao_otb_validar_projecao(p_base date,p_projecao jsonb,p_tetos jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if p_base is null or jsonb_typeof(p_projecao) is distinct from 'array' or jsonb_typeof(p_tetos) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_projecao)<>12 or jsonb_array_length(p_tetos)<>3 then return false; end if;
 if exists(select 1 from rows from(jsonb_to_recordset(p_projecao) as (mes date,pior_caixa_livre numeric,limite_acumulado numeric)) with ordinality x(mes,pior_caixa_livre,limite_acumulado,ord) where mes is distinct from (date_trunc('month',p_base)+(ord-1)*interval '1 month')::date or pior_caixa_livre is null or abs(pior_caixa_livre)>1e12 or limite_acumulado is null or limite_acumulado<0 or limite_acumulado>1e12 or limite_acumulado<>round(limite_acumulado,2)) then return false; end if;
 if exists(select 1 from jsonb_to_recordset(p_projecao) x(mes date,limite_acumulado numeric) where x.limite_acumulado>greatest(0,(select min(y.pior_caixa_livre) from jsonb_to_recordset(p_projecao) y(mes date,pior_caixa_livre numeric) where y.mes>=x.mes))) then return false; end if;
 if exists(select 1 from rows from(jsonb_to_recordset(p_tetos) as (mes date,teto numeric)) with ordinality x(mes,teto,ord) where mes is distinct from (date_trunc('month',p_base)+ord*interval '1 month')::date or teto is null or teto<0 or teto>1e12 or teto<>round(teto,2)) then return false; end if;
 return true;
exception when data_exception then return false;
end $$;
revoke all on function painel.gestao_otb_validar_projecao(date,jsonb,jsonb) from public,anon,authenticated;
create function public.fn_gestao_otb_homologar_calculo(p_base date,p_projecao jsonb,p_tetos jsonb,p_linhas jsonb,p_semanas jsonb,p_primeira date,p_abertura numeric,p_piso numeric,p_ressalvas jsonb,p_evidencia text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='12s' set lock_timeout='3s' as $$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; u uuid:=(select auth.uid()); a jsonb; c numeric; v_id bigint; v_now timestamptz:=now();
begin
 if u is null or not exists(select 1 from public.profiles p where p.id=u and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_base is distinct from d or p_abertura is null or abs(p_abertura)>1e12 or p_abertura<>round(p_abertura,2) or p_piso is null or p_piso<1000000 or p_piso>1e12 or p_piso<>round(p_piso,2) or p_evidencia is null or length(trim(p_evidencia)) not between 10 and 500 or jsonb_typeof(p_ressalvas) is distinct from 'array' or length(p_ressalvas::text)>20000 then raise exception 'Dados de homologação inválidos' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(74231002);
 a:=public.fn_gestao_caixa_atual_status();
 if a->>'certificado' is distinct from 'true' or (a->>'saldo_confirmado')::numeric is distinct from p_abertura then raise exception 'Caixa atual não certificado ou saldo alterado' using errcode='P0001'; end if;
 if exists(select 1 from painel.v_sosal_pendencias_caixa where tipo_pendencia not in ('CARGA_ANTIGA','CONCILIACAO_BANCARIA_PENDENTE')) or exists(select 1 from painel.v_sosal_extratos_divergencias_pendentes) then raise exception 'Há divergência bancária pendente' using errcode='P0001'; end if;
 if not painel.gestao_otb_validar_projecao(d,p_projecao,p_tetos) then raise exception 'Projeção 12M inválida' using errcode='22023'; end if;
 c:=(p_tetos->0->>'teto')::numeric;
 if not painel.gestao_otb_validar_limites(p_linhas,p_semanas,d,p_primeira,c) then raise exception 'Verba ou calendário inválido' using errcode='22023'; end if;
 if exists(select 1 from jsonb_to_recordset(p_semanas) s(data date,limite numeric) join jsonb_to_recordset(p_projecao) m(mes date,limite_acumulado numeric) on m.mes=date_trunc('month',s.data)::date where s.limite>m.limite_acumulado) then raise exception 'Calendário superior ao limite mensal' using errcode='22023'; end if;
 if exists(select 1 from painel.gestao_otb_limite_certificado where data_base=d) then raise exception 'Já existe homologação para esta data; preserve a versão registrada' using errcode='22023'; end if;
 insert into painel.gestao_otb_limite_certificado(data_base,competencia,projecao_aprovada_em,linhas,semanas,primeira_data,evidencia,aprovado_por,aprovado_em) values(d,(date_trunc('month',d)+interval '1 month')::date,v_now,p_linhas,p_semanas,p_primeira,trim(p_evidencia),u,v_now) returning id into v_id;
 insert into painel.gestao_otb_homologacao_calculo values(v_id,p_projecao,p_tetos,p_abertura,p_piso,'MOTOR_ZACARINI_2314',md5((a->'registros')::text),p_ressalvas,v_now);
 return v_id;
end $$;
revoke all on function public.fn_gestao_otb_homologar_calculo(date,jsonb,jsonb,jsonb,jsonb,date,numeric,numeric,jsonb,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_otb_homologar_calculo(date,jsonb,jsonb,jsonb,jsonb,date,numeric,numeric,jsonb,text) to authenticated;
create function public.fn_gestao_otb_certificado_atual()
returns jsonb language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; a jsonb; j jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 a:=public.fn_gestao_caixa_atual_status();
 select jsonb_build_object('id',l.id,'data_base',l.data_base,'competencia',l.competencia,'linhas',l.linhas,'semanas',l.semanas,'projecao',h.projecao,'tetos_3m',h.tetos_3m,'aprovado_em',l.aprovado_em,'saldo_abertura',h.saldo_abertura,'vigente',coalesce(a->>'certificado'='true' and h.assinatura_caixa=md5((a->'registros')::text) and not exists(select 1 from painel.v_sosal_pendencias_caixa where tipo_pendencia not in ('CARGA_ANTIGA','CONCILIACAO_BANCARIA_PENDENTE')) and not exists(select 1 from painel.v_sosal_extratos_divergencias_pendentes),false)) into j from painel.gestao_otb_limite_certificado l join painel.gestao_otb_homologacao_calculo h on h.limite_id=l.id where l.data_base=d;
 return j;
end $$;
revoke all on function public.fn_gestao_otb_certificado_atual() from public,anon,authenticated;
grant execute on function public.fn_gestao_otb_certificado_atual() to authenticated;