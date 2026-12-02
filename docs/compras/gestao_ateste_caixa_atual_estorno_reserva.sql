create table painel.gestao_caixa_ateste_atual (
 id bigint generated always as identity primary key,
 conta_ref text not null,
 data_base date not null,
 data_saldo_siscom date not null,
 importacao_id bigint not null references painel.alex_extratos_importacoes(id),
 arquivo_hash text not null,
 saldo_siscom numeric(18,2) not null,
 saldo_banco numeric(18,2) not null,
 evidencia text not null check(length(trim(evidencia)) between 10 and 500),
 registrado_por uuid not null,
 registrado_em timestamptz not null default now()
);
alter table painel.gestao_caixa_ateste_atual enable row level security;
revoke all on painel.gestao_caixa_ateste_atual from public,anon,authenticated;
create index on painel.gestao_caixa_ateste_atual(conta_ref,data_base,id desc);
create function public.fn_gestao_caixa_atestar_atual(p_conta text,p_data_saldo date,p_saldo numeric,p_evidencia text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; r record; f record; n bigint;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles where id=(select auth.uid()) and role='master' and ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_conta is null or p_data_saldo is null or p_saldo is null or abs(p_saldo)>1e12 or p_saldo<>round(p_saldo,2) or p_evidencia is null or length(trim(p_evidencia)) not between 10 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(74231002);
 select * into r from painel.v_sosal_recencia_extratos where referencia_tecnica=p_conta and data_ultimo_saldo=p_data_saldo and saldo_informado_siscom is not null;
 if not found then raise exception 'Saldo de origem alterado ou inexistente' using errcode='22023'; end if;
 select id,arquivo_sha256,saldo_final into f from painel.alex_extratos_importacoes where conta_ref=p_conta order by registrado_em desc,id desc limit 1;
 if not found or f.arquivo_sha256 is null then raise exception 'Arquivo de origem indisponível' using errcode='22023'; end if;
 insert into painel.gestao_caixa_ateste_atual(conta_ref,data_base,data_saldo_siscom,importacao_id,arquivo_hash,saldo_siscom,saldo_banco,evidencia,registrado_por) values(p_conta,d,p_data_saldo,f.id,f.arquivo_sha256,r.saldo_informado_siscom,p_saldo,trim(p_evidencia),(select auth.uid())) returning id into n;
 return n;
end $$;
revoke all on function public.fn_gestao_caixa_atestar_atual(text,date,numeric,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_caixa_atestar_atual(text,date,numeric,text) to authenticated;
create function public.fn_gestao_caixa_atual_status()
returns jsonb language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; j jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles where id=(select auth.uid()) and role='master' and ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 with fonte as (
 select r.referencia_tecnica conta_ref,r.numero_conta,r.data_ultimo_saldo,r.saldo_informado_siscom,
 f.id importacao_id, f.arquivo_sha256, f.saldo_final,
 a.id ateste_id,a.saldo_banco,a.evidencia,a.registrado_em,
 coalesce(a.data_saldo_siscom=r.data_ultimo_saldo and a.saldo_siscom=r.saldo_informado_siscom and a.importacao_id=f.id and a.arquivo_hash=f.arquivo_sha256 and a.saldo_banco=r.saldo_informado_siscom and f.saldo_final=r.saldo_informado_siscom,false) coincide,
 exists(select 1 from painel.sosal_extratos_auditoria_interna au where au.importacao_id=f.id and au.arquivo_sha256=f.arquivo_sha256 and au.resultado='CONFERE') auditado
 from painel.v_sosal_recencia_extratos r
 left join lateral(select id,arquivo_sha256,saldo_final from painel.alex_extratos_importacoes where conta_ref=r.referencia_tecnica order by registrado_em desc,id desc limit 1) f on true
 left join lateral(select * from painel.gestao_caixa_ateste_atual where conta_ref=r.referencia_tecnica and data_base=d order by id desc limit 1) a on true
 )
 select jsonb_build_object('data_base',d,'contas',count(*),'confirmadas',count(*) filter(where coincide),'auditadas',count(*) filter(where auditado),'certificado',count(*)>0 and bool_and(coincide and auditado),'saldo_confirmado',case when count(*)>0 and bool_and(coincide and auditado) then sum(saldo_informado_siscom) else null end,'registros',coalesce(jsonb_agg(jsonb_build_object('conta_ref',conta_ref,'numero_conta',numero_conta,'data_ultimo_saldo',data_ultimo_saldo,'saldo_siscom',saldo_informado_siscom,'saldo_banco',saldo_banco,'evidencia',evidencia,'registrado_em',registrado_em,'confere',coincide,'auditado',auditado) order by numero_conta),'[]'::jsonb)) into j from fonte;
 return j;
end $$;
revoke all on function public.fn_gestao_caixa_atual_status() from public,anon,authenticated;
grant execute on function public.fn_gestao_caixa_atual_status() to authenticated;
-- Estorno auditado de reserva não emitida. Não libera pedido já vinculado.
create table painel.gestao_pedido_reserva_estorno (
 reserva_id bigint primary key references painel.gestao_pedido_reserva_financeira(id),
 evidencia text not null check(length(trim(evidencia)) between 10 and 500),
 registrado_por uuid not null,registrado_em timestamptz not null default now()
);
alter table painel.gestao_pedido_reserva_estorno enable row level security;
revoke all on painel.gestao_pedido_reserva_estorno from public,anon,authenticated;
create or replace function painel.gestao_pedido_proteger_reserva() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from painel.gestao_pedido_reserva_financeira r where r.cotacao_id=new.cotacao_id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r.id)) then raise exception 'Pedido com reserva financeira: exige estorno financeiro formal' using errcode='22023'; end if;
 return new;
end $$;
create function public.fn_gestao_pedido_estornar_financeiro(p_id bigint,p_evidencia text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='8s' set lock_timeout='3s' as $$
declare r painel.gestao_pedido_reserva_financeira%rowtype;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles where id=(select auth.uid()) and role='master' and ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_id is null or p_evidencia is null or length(trim(p_evidencia)) not between 10 and 500 then raise exception 'Evidência obrigatória' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(74231002);
 perform 1 from public.compras_cotacao_rascunhos where id=p_id for update;
 select * into r from painel.gestao_pedido_reserva_financeira where cotacao_id=p_id;
 if not found then raise exception 'Reserva inexistente' using errcode='22023'; end if;
 if exists(select 1 from painel.gestao_pedido_reserva_estorno where reserva_id=r.id) then return r.id; end if;
 if exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id) then raise exception 'Pedido emitido: baixa depende de conciliação fiscal/financeira' using errcode='22023'; end if;
 insert into painel.gestao_pedido_reserva_estorno values(r.id,trim(p_evidencia),(select auth.uid()),now());
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(p_id,'CANCELADO','Estorno financeiro documentado: '||left(trim(p_evidencia),460),(select auth.uid()));
 return r.id;
end $$;
revoke all on function public.fn_gestao_pedido_estornar_financeiro(bigint,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_estornar_financeiro(bigint,text) to authenticated;
