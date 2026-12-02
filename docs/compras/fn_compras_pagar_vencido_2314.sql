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
 with carga as (select t.importacao_id,max(t.importado_em) data_importacao from painel.alex_rpa_titulos_abertos t where t.relatorio='fornecedores_a_pagar' group by t.importacao_id order by max(t.importado_em) desc,t.importacao_id desc limit 1)
 select p_data_base,c.data_importacao,count(*) filter(where t.vencimento<p_data_base),coalesce(sum(t.valor_liquido) filter(where t.vencimento<p_data_base),0),count(*) filter(where t.vencimento is null or t.valor_liquido is null or t.valor_liquido<0)
 from carga c join painel.alex_rpa_titulos_abertos t on t.importacao_id=c.importacao_id and t.relatorio='fornecedores_a_pagar' group by c.data_importacao;
end $function$
;
revoke all on function public.fn_compras_pagar_vencido_2314(date) from public,anon;
grant execute on function public.fn_compras_pagar_vencido_2314(date) to authenticated;
