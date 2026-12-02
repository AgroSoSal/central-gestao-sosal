CREATE OR REPLACE FUNCTION public.fn_compras_agenda_12m_2314(p_inicio date)
 RETURNS TABLE(mes date, receber_identificado numeric, pagar_identificado numeric, titulos_receber bigint, titulos_pagar bigint, saldo_contratado_identificado numeric, ultima_importacao_pagar timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare v_inicio date:=date_trunc('month',p_inicio)::date;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Somente Master ativo' using errcode='42501'; end if;
 if p_inicio is null or v_inicio<date '2025-01-01' or v_inicio>date '2035-01-01' then raise exception 'Data inicial inválida' using errcode='22023'; end if;
 return query
 with principal as (
 select date_trunc('month',r.vencto)::date competencia,
 case when count(*) filter(where r.vlr_titulo is null)>0 then null::numeric else sum(r.vlr_titulo) end total,count(*) qtd
 from painel.receber r where r.vencto>=greatest(v_inicio,current_date) and r.vencto<v_inicio+interval '12 months'
 and upper(coalesce(r.razao_social,'')) not in ('A3 COMERCIO DE EMBALAGENS E SERVICOS LTDA','JH COMERCIO E SERVICOS LTDA','RZ MANUTENCAO, COMERCIO E SERVICOS LTDA','PC SERVICOS ADMINISTRATIVO LTDA') group by 1
 ), agenda as (
 select a.mes,case when p.qtd is null then 0::numeric else p.total end recebimento,a.pagar_identificado,coalesce(p.qtd,0) qtd,a.titulos_pagar,a.ultima_importacao_pagar
 from public.fn_otb_agenda_contratada_12m_237(v_inicio) a left join principal p on p.competencia=a.mes
 )
 select a.mes,a.recebimento,a.pagar_identificado,a.qtd,a.titulos_pagar,a.recebimento-a.pagar_identificado,a.ultima_importacao_pagar from agenda a order by a.mes;
end $function$
;

CREATE OR REPLACE FUNCTION public.fn_compras_agenda_26s_2314(p_inicio date)
 RETURNS TABLE(inicio date, fim date, receber_identificado numeric, pagar_identificado numeric, titulos_receber bigint, titulos_pagar bigint, ultima_importacao_pagar timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Somente Master ativo' using errcode='42501'; end if;
 if p_inicio is null or p_inicio<date '2025-01-01' or p_inicio>current_date+1 then raise exception 'Data inicial inválida' using errcode='22023'; end if;
 return query
 with principal as (
 select (p_inicio+((r.vencto-p_inicio)/7)*7)::date semana,
 case when count(*) filter(where r.vlr_titulo is null)>0 then null::numeric else sum(r.vlr_titulo) end total,count(*) qtd
 from painel.receber r where r.vencto>=p_inicio and r.vencto<p_inicio+182
 and upper(coalesce(r.razao_social,'')) not in ('A3 COMERCIO DE EMBALAGENS E SERVICOS LTDA','JH COMERCIO E SERVICOS LTDA','RZ MANUTENCAO, COMERCIO E SERVICOS LTDA','PC SERVICOS ADMINISTRATIVO LTDA') group by 1
 )
 select a.inicio,a.fim,case when p.qtd is null then 0::numeric else p.total end,a.pagar_identificado,coalesce(p.qtd,0),a.titulos_pagar,a.ultima_importacao_pagar
 from public.fn_compras_dashboard_agenda_26s_237(p_inicio) a left join principal p on p.semana=a.inicio order by a.inicio;
end $function$
;

revoke all on function public.fn_compras_agenda_26s_2314(date),public.fn_compras_agenda_12m_2314(date) from public,anon;
grant execute on function public.fn_compras_agenda_26s_2314(date),public.fn_compras_agenda_12m_2314(date) to authenticated;
