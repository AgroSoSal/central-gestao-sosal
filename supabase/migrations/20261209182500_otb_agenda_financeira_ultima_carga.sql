-- Reduz a leitura da agenda da OTB mantendo o recorte, os valores e o acesso.
SET LOCAL lock_timeout = '1500ms';
SET LOCAL statement_timeout = '12s';
CREATE INDEX ix_rpa_abertos_ultima_carga_fornecedores
  ON painel.alex_rpa_titulos_abertos (importado_em DESC, importacao_id DESC)
  WHERE relatorio = 'fornecedores_a_pagar';

CREATE OR REPLACE FUNCTION public.fn_compras_agenda_26s_2314(p_inicio date)
 RETURNS TABLE(inicio date, fim date, receber_identificado numeric, pagar_identificado numeric, titulos_receber bigint, titulos_pagar bigint, ultima_importacao_pagar timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Somente Master ativo' using errcode='42501'; end if;
 if p_inicio is null or p_inicio<date '2025-01-01' or p_inicio>current_date+1 or p_inicio>date '2035-01-01' then raise exception 'Data inicial inválida' using errcode='22023'; end if;
 return query
 with principal as (
 select (p_inicio+((r.vencto-p_inicio)/7)*7)::date semana,
 case when count(*) filter(where r.vlr_titulo is null)>0 then null::numeric else sum(r.vlr_titulo) end total,count(*) qtd
 from painel.receber r where r.vencto>=p_inicio and r.vencto<p_inicio+182
 and upper(coalesce(r.razao_social,'')) not in ('A3 COMERCIO DE EMBALAGENS E SERVICOS LTDA','JH COMERCIO E SERVICOS LTDA','RZ MANUTENCAO, COMERCIO E SERVICOS LTDA','PC SERVICOS ADMINISTRATIVO LTDA') group by 1
 )
 select a.inicio,a.fim,case when p.qtd is null then 0::numeric else p.total end,a.pagar_identificado,coalesce(p.qtd,0),a.titulos_pagar,a.ultima_importacao_pagar
 from (with semanas as (
    select (p_inicio + g.n * 7)::date as inicio,
           (p_inicio + g.n * 7 + 6)::date as fim
    from generate_series(0, 25) as g(n)
  ), ultima_carga as (select t.importacao_id,t.importado_em from painel.alex_rpa_titulos_abertos t where t.relatorio='fornecedores_a_pagar' order by t.importado_em desc,t.importacao_id desc limit 1), a_pagar as (
    select (p_inicio + ((t.vencimento - p_inicio) / 7) * 7)::date as semana,
      sum(t.valor_liquido) as total, count(*) as titulos
    from painel.alex_rpa_titulos_abertos t
    join ultima_carga uc on uc.importacao_id = t.importacao_id
    where t.relatorio = 'fornecedores_a_pagar'
      and t.vencimento >= p_inicio and t.vencimento < p_inicio + 182
      and t.valor_liquido is not null
    group by 1
  )
  select s.inicio, s.fim,
    coalesce(p.total,0)::numeric as pagar_identificado, coalesce(p.titulos,0)::bigint as titulos_pagar, uc.importado_em as ultima_importacao_pagar
  from semanas s
  cross join (select max(x.importado_em) as importado_em from ultima_carga x) uc
  left join a_pagar p on p.semana = s.inicio
  order by s.inicio) a left join principal p on p.semana=a.inicio order by a.inicio;
end $function$;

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
 from (with meses as (
    select (v_inicio+(g.n*interval '1 month'))::date mes
    from generate_series(0,11) as g(n)
  ), ultima_carga as (select t.importacao_id,t.importado_em from painel.alex_rpa_titulos_abertos t where t.relatorio='fornecedores_a_pagar' order by t.importado_em desc,t.importacao_id desc limit 1), pagamentos as (
    select date_trunc('month',a.vencimento)::date mes,
           sum(a.valor_liquido) total,count(*) qtd
    from painel.alex_rpa_titulos_abertos a
    join ultima_carga u on u.importacao_id=a.importacao_id
    where a.relatorio='fornecedores_a_pagar'
      and a.vencimento>=greatest(v_inicio,current_date)
      and a.vencimento<(v_inicio+interval '12 months')
      and a.valor_liquido is not null
    group by 1
  )
  select m.mes,coalesce(p.total,0) as pagar_identificado, coalesce(p.qtd,0) as titulos_pagar, u.importado_em as ultima_importacao_pagar
  from meses m
  cross join (select max(x.importado_em) importado_em from ultima_carga x) u
  left join pagamentos p on p.mes=m.mes
  order by m.mes) a left join principal p on p.competencia=a.mes
 )
 select a.mes,a.recebimento,a.pagar_identificado,a.qtd,a.titulos_pagar,a.recebimento-a.pagar_identificado,a.ultima_importacao_pagar from agenda a order by a.mes;
end $function$;

CREATE OR REPLACE FUNCTION public.fn_compras_pagar_vencido_2314(p_data_base date)
 RETURNS TABLE(data_base date, ultima_importacao timestamp with time zone, titulos_vencidos bigint, valor_vencido numeric, titulos_invalidos bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Somente Master ativo' using errcode='42501'; end if;
 if p_data_base is null or p_data_base<date '2025-01-01' or p_data_base>(now() at time zone 'America/Campo_Grande')::date+1 then raise exception 'Data-base inválida' using errcode='22023'; end if;
 return query
 with carga as (select t.importacao_id,t.importado_em as data_importacao from painel.alex_rpa_titulos_abertos t where t.relatorio='fornecedores_a_pagar' order by t.importado_em desc,t.importacao_id desc limit 1)
 select p_data_base,c.data_importacao,count(*) filter(where t.vencimento<p_data_base),coalesce(sum(t.valor_liquido) filter(where t.vencimento<p_data_base),0),count(*) filter(where t.vencimento is null or t.valor_liquido is null or t.valor_liquido<0)
 from carga c join painel.alex_rpa_titulos_abertos t on t.importacao_id=c.importacao_id and t.relatorio='fornecedores_a_pagar' group by c.data_importacao;
end $function$;

