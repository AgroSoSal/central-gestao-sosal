-- Registro de conferência externa; não modifica extratos nem libera OTB.
create table painel.gestao_conferencia_bancaria (
 id bigint generated always as identity primary key,
 conta_ref text not null,
 data_saldo date not null,
 saldo_siscom numeric(18,2) not null,
 saldo_banco numeric(18,2) not null,
 evidencia text not null check(length(trim(evidencia)) between 10 and 500),
 registrado_por uuid not null,
 registrado_em timestamptz not null default now()
);
alter table painel.gestao_conferencia_bancaria enable row level security;
revoke all on painel.gestao_conferencia_bancaria from public,anon,authenticated;
create index on painel.gestao_conferencia_bancaria(conta_ref,data_saldo,id desc);
create function public.fn_gestao_conferencia_bancaria_registrar(p_conta text,p_data date,p_saldo numeric,p_evidencia text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare v_saldo numeric; v_id bigint; v_count integer;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_conta is null or p_data is null or p_data>(now() at time zone 'America/Campo_Grande')::date or p_saldo is null or not (p_saldo between -1000000000000 and 1000000000000) or p_saldo<>round(p_saldo,2) or p_evidencia is null or length(trim(p_evidencia)) not between 10 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 select count(*),min(s.saldo_final_oficial) into v_count,v_saldo from painel.alex_extratos_saldos s where s.conta_ref=p_conta and s.data_saldo=p_data;
 if v_count<>1 or v_saldo is null then raise exception 'Saldo Siscom único na mesma data obrigatório' using errcode='22023'; end if;
 insert into painel.gestao_conferencia_bancaria(conta_ref,data_saldo,saldo_siscom,saldo_banco,evidencia,registrado_por) values(p_conta,p_data,round(v_saldo,2),p_saldo,trim(p_evidencia),(select auth.uid())) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.fn_gestao_conferencia_bancaria_registrar(text,date,numeric,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_conferencia_bancaria_registrar(text,date,numeric,text) to authenticated;
create function public.fn_gestao_conferencia_bancaria_listar()
returns table(id bigint,conta_ref text,data_saldo date,saldo_siscom numeric,saldo_banco numeric,evidencia text,registrado_em timestamptz) language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 return query select a.id,a.conta_ref,a.data_saldo,a.saldo_siscom,a.saldo_banco,a.evidencia,a.registrado_em from painel.gestao_conferencia_bancaria a order by a.id desc limit 100;
end $$;
revoke all on function public.fn_gestao_conferencia_bancaria_listar() from public,anon,authenticated;
grant execute on function public.fn_gestao_conferencia_bancaria_listar() to authenticated;