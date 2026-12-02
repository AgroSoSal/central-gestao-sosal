-- Reaproveitamento de evidência externa previamente registrada.
-- NÃO transforma auditoria aritmética SISCOM em conciliação bancária.
-- Não insere atestes nem aprova valores automaticamente.
create or replace function public.fn_gestao_caixa_atual_status()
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
 left join lateral(
   -- Reaproveita evidência externa de mesma data/saldo, sem duplicar o registro
   -- ou declarar que uma conferência antiga ocorreu hoje. A evidência mais
   -- recente prevalece, inclusive se apontar divergência.
   select e.* from (
    select x.id,x.data_saldo_siscom,x.saldo_siscom,x.saldo_banco,x.importacao_id,x.arquivo_hash,x.evidencia,x.registrado_em
    from painel.gestao_caixa_ateste_atual x
    where x.conta_ref=r.referencia_tecnica and x.data_base=d
    union all
    select h.id,h.data_saldo,h.saldo_siscom,h.saldo_banco,f.id,f.arquivo_sha256,
       'Conferência bancária existente #'||h.id::text||': '||h.evidencia,h.registrado_em
    from painel.gestao_conferencia_bancaria h
    where h.conta_ref=r.referencia_tecnica and h.data_saldo=d and r.data_ultimo_saldo=d
   ) e order by e.registrado_em desc,e.id desc limit 1
 ) a on true
 )
 select jsonb_build_object('data_base',d,'contas',count(*),'confirmadas',count(*) filter(where coincide),'auditadas',count(*) filter(where auditado),'certificado',count(*)>0 and bool_and(coincide and auditado),'saldo_confirmado',case when count(*)>0 and bool_and(coincide and auditado) then sum(saldo_informado_siscom) else null end,'registros',coalesce(jsonb_agg(jsonb_build_object('conta_ref',conta_ref,'numero_conta',numero_conta,'data_ultimo_saldo',data_ultimo_saldo,'saldo_siscom',saldo_informado_siscom,'saldo_banco',saldo_banco,'evidencia',evidencia,'registrado_em',registrado_em,'confere',coincide,'auditado',auditado) order by numero_conta),'[]'::jsonb)) into j from fonte;
 return j;
end $$;
revoke all on function public.fn_gestao_caixa_atual_status() from public,anon,authenticated;
grant execute on function public.fn_gestao_caixa_atual_status() to authenticated;
