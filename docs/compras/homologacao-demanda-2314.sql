-- PROPOSTA PARA MIGRAÇÃO: não aplicada no banco de produção.
-- Zacarini 2.3.14: ABCEstoque_DDE!M:N,S e Atendimento Fornecedor!I,AH.
-- H5:H10 = 0 na planilha recebida. Usa a mesma janela e grupos comparáveis
-- da projeção ABC existente. Não concede aprovação de compra.
create function public.fn_compras_atendimento_demanda_2314(p_data_base date,p_codigos text[],p_filial text)
returns table(produto_codigo text,grupo_subgrupo text,venda_dia_prevista_rede numeric,venda_dia_prevista_filial numeric,data_fim date)
language plpgsql stable security definer set search_path='' set statement_timeout='8s' set lock_timeout='2s' as $$
begin
  if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then
    raise exception 'Acesso restrito ao Master ativo' using errcode='42501';
  end if;
  if p_data_base is null or p_data_base<date '2022-01-01' or p_data_base>current_date+interval '30 days'
    or p_filial is null or p_filial not in ('REDE','BDS','CG','RIO','CX','PG','AN')
    or p_codigos is null or cardinality(p_codigos) not between 1 and 40
    or exists(select 1 from unnest(p_codigos) c where c is null or length(btrim(c)) not between 1 and 60) then
    raise exception 'Seleção inválida' using errcode='22023';
  end if;
  return query
  with fonte as (
  select a.produto_cod, a.grupo_subgrupo, a.loja, a.qtde_90d, a.qtde_base_aa, a.qtde_prox_aa, a.data_fim
  from painel.mv_abc_janelas a
  where left(a.grupo_subgrupo,2) in ('1.','2.','3.','4.')
    and a.data_fim <= p_data_base
), foto as (
  select max(f.data_fim) as dia from fonte f
), atual as (
  select f.* from fonte f join foto t on f.data_fim=t.dia
  where (select count(distinct f2.loja) from fonte f2 where f2.data_fim=t.dia
    and f2.loja in ('Bandeirantes','Campo Grande','Rio Verde','Coxim','Pedro Gomes','Anastácio'))=6
), grupos as (
  select f.grupo_subgrupo,
    sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde'))
    /nullif(sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')),0) as crescimento
  from atual f group by f.grupo_subgrupo
), skus as (
  select f.produto_cod, f.grupo_subgrupo, max(f.data_fim) as fim,
    sum(f.qtde_90d) as historico_rede,
    sum(f.qtde_90d) filter (where f.loja=case p_filial
      when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande'
      when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim'
      when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end) as historico_filial,
    sum(f.qtde_prox_aa) filter (where f.loja<>'Anastácio') as proximo_aa,
    sum(f.qtde_90d) filter (where f.loja='Anastácio') as loja_nova,
    sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_90,
    sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_base
  from atual f where f.produto_cod::text=any(p_codigos)
  group by f.produto_cod, f.grupo_subgrupo
), previsao as (
  select s.*, greatest(0,least(4,coalesce(s.comp_90/nullif(s.comp_base,0),g.crescimento,1)))
    * coalesce(s.proximo_aa,0)+coalesce(s.loja_nova,0) as qty_prev
  from skus s left join grupos g on g.grupo_subgrupo=s.grupo_subgrupo
)
select p.produto_cod::text, p.grupo_subgrupo::text, (p.qty_prev/90)::numeric,
  (case when p_filial='REDE' then p.qty_prev/90
        when p.historico_rede>0 then p.qty_prev/90 * coalesce(p.historico_filial,0)/p.historico_rede
        else 0 end)::numeric,
  p.fim::date
from previsao p
where p.qty_prev>=0 and p.historico_rede>=0 and coalesce(p.historico_filial,0)>=0
order by p.produto_cod,p.grupo_subgrupo;
end $$;
revoke all on function public.fn_compras_atendimento_demanda_2314(date,text[],text) from public,anon;
grant execute on function public.fn_compras_atendimento_demanda_2314(date,text[],text) to authenticated;
