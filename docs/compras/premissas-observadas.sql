create or replace function public.fn_gestao_otb_premissas_observadas(p_data_base date)
returns jsonb language plpgsql stable security definer set search_path to '' set statement_timeout to '8s' as $$
declare v_inicio date; v_fim date; resultado jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_data_base is null or p_data_base <> (now() at time zone 'America/Campo_Grande')::date then raise exception 'Data-base deve ser a data atual' using errcode='22023'; end if;
 v_fim:=date_trunc('month',p_data_base)::date;
 v_inicio:=(v_fim-interval '3 months')::date;
 with v as (
 select date_trunc('month',data)::date mes,sum(vda_bruta) faturamento,count(distinct linha) linhas
 from painel.mv_venda_dia_linha where data>=v_inicio and data<v_fim and visao='saida' and linha in (1,2,3,4) group by 1
 ), d as (
 select date_trunc('month',data_pagto)::date mes,
 -sum(valor) filter(where nivel1='2.DESPESAS' and nivel2 in ('2.1.LOGISTICA','2.3.ADMINISTRATIVO','2.4.INDUSTRIAL','2.5.TAXAS','2.6.MARKETING')) despesas,
 -sum(valor) filter(where nivel1 in ('1.IMPOSTOS','7 TRIBUTOS E IMPOSTOS CUSTO ABATIMENTO')) tributos,
 -sum(valor) filter(where nivel1='2.DESPESAS' and nivel2='2.2.PESSOAL') pessoal,count(distinct filial) filiais
 from painel.despesas where regime='caixa' and data_pagto>=v_inicio and data_pagto<v_fim and filial in ('AN','BDS','CG','CX','PG','RIO') group by 1
 ), p as (
 select left(grupo_subgrupo,1)::integer linha,valor_pendente,calculado_em,
 case when regexp_replace(coalesce(condicao_pagamento,''),'[[:space:]]','','g') ~ '^[0-9]{1,3}(/[0-9]{1,3}){0,9}$' then string_to_array(regexp_replace(condicao_pagamento,'[[:space:]]','','g'),'/')::integer[]
 when btrim(coalesce(condicao_pagamento,'')) ~* '^[0-9]{1,3}d$' then array[left(btrim(condicao_pagamento),length(btrim(condicao_pagamento))-1)::integer] end dias
 from painel.alex_pedidos_em_aberto where valor_pendente>0 and coalesce(decisao,'') not in ('Segurar','Cancelar','Já pago') and left(grupo_subgrupo,2) in ('1.','2.','3.','4.')
 ), prazos as (
 select linha,count(*) itens,sum(valor_pendente) valor,sum(valor_pendente) filter(where dias is not null and cardinality(dias)>0 and (select max(x) from unnest(dias) x)<=365) com_prazo,
 sum(valor_pendente*(select avg(x) from unnest(dias) x)) filter(where dias is not null and cardinality(dias)>0 and (select max(x) from unnest(dias) x)<=365)/nullif(sum(valor_pendente) filter(where dias is not null and cardinality(dias)>0 and (select max(x) from unnest(dias) x)<=365),0) pmp,
 min((calculado_em at time zone 'America/Campo_Grande')::date) data_carteira
 from p group by 1
 )
 select jsonb_build_object('data_base',p_data_base,'inicio',v_inicio,'fim_exclusivo',v_fim,
 'historico',(select coalesce(jsonb_agg(to_jsonb(h) order by mes),'[]'::jsonb) from (select v.*,d.despesas,d.tributos,d.pessoal,d.filiais from v join d using(mes)) h),
 'prazos',(select coalesce(jsonb_agg(to_jsonb(prazos) order by linha),'[]'::jsonb) from prazos)) into resultado;
 return resultado;
end $$;
revoke all on function public.fn_gestao_otb_premissas_observadas(date) from public, anon, authenticated;
grant execute on function public.fn_gestao_otb_premissas_observadas(date) to authenticated;