-- Somente quantidades consolidadas do SISCOM, sem ampliar escopo de compras.
create or replace function public.compras_catalogo_estoque_rede(p_codigos text[])
returns table(produto_cod text, estoque_rede numeric)
language plpgsql stable security definer
set search_path to ''
set statement_timeout to '4s'
set lock_timeout to '2s'
as $function$
begin
  if (select auth.uid()) is null or not (
    erp.master_ativo() is true or cardinality(public.compras_minhas_filiais()) > 0
  ) then
    raise exception 'Consulta restrita a Compras' using errcode='42501';
  end if;
  if p_codigos is null or cardinality(p_codigos) not between 1 and 15 or exists (
    select 1 from unnest(p_codigos) c(codigo) where c.codigo is null or length(btrim(c.codigo)) not between 1 and 40
  ) then
    raise exception 'Informe de 1 a 15 códigos válidos' using errcode='22023';
  end if;
  return query
    select c.codigo, sum(e.qtde)::numeric
    from (select distinct i.codigo from unnest(p_codigos) i(codigo)) c
    left join painel.estoque e on e.produto_cod=c.codigo and e.filial in ('BDS','CG','RIO','CX','PG','AN')
    group by c.codigo;
end;
$function$;
revoke all on function public.compras_catalogo_estoque_rede(text[]) from public, anon;
grant execute on function public.compras_catalogo_estoque_rede(text[]) to authenticated;

CREATE OR REPLACE FUNCTION public.erp_restringir_api_funcionario()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caminho text:=current_setting('request.path',true); papel text:=current_setting('role',true); h jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
begin
 if papel is distinct from 'authenticated' then return; end if;
 -- Conta de Compras tem acesso às operações nominadas após ativação e atribuição de filial.
 -- O vínculo persiste após revogação e não depende de metadados editáveis.
 if exists (select 1 from erp.cadastros_autorizados c
             where c.usuario_id=(select auth.uid()) and c.area='compras') then
   if coalesce(h->>'accept-profile','public')='public' and coalesce(h->>'content-profile','public')='public' then
     if caminho=any(array['/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/compras_concluir_primeiro_login']) then return; end if;
     if caminho=any(array[
       '/rpc/compras_comprador_catalogo',
       '/rpc/compras_catalogo_estoque_rede',
       '/rpc/compras_comprador_historico',
       '/rpc/compras_comprador_rascunhos',
       '/rpc/compras_comprador_rascunho',
       '/rpc/compras_minhas_filiais',
       '/rpc/compras_reposicao_operacional',
       '/rpc/compras_comprador_opcoes',
       '/rpc/compras_comprador_carteira',
       '/rpc/compras_comprador_meus_pedidos',
       '/rpc/compras_comprador_rupturas',
       '/rpc/compras_comprador_gravar',
       '/rpc/compras_comprador_enviar_rascunho',
       '/rpc/compras_comprador_previsao',
       '/rpc/compras_pedidos_operacionais',
       '/rpc/compras_entregas_operacionais'
     ]) and erp.comprador_piloto_ativo() is true and cardinality(public.compras_minhas_filiais())>0 then return; end if;
   end if;
   raise exception 'Operação fora do perfil de Compras' using errcode='42501';
 end if;
 if erp.master_ativo() then return; end if;
 if coalesce(h->>'accept-profile','public')<>'public' or coalesce(h->>'content-profile','public')<>'public' then raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501'; end if;
 if auth.uid() is not null and caminho=any(array[
 '/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/erp_remuneracao_catalogo','/rpc/erp_remuneracao_previa','/rpc/erp_remuneracao_analise','/rpc/erp_remuneracao_fechamentos','/rpc/erp_remuneracao_rotativo','/rpc/erp_remuneracao_operacao','/rpc/erp_remuneracao_resumo','/rpc/erp_remuneracao_configuracao','/rpc/erp_remuneracao_salvar_meta','/rpc/erp_remuneracao_salvar_dde','/rpc/erp_remuneracao_salvar_item','/rpc/erp_remuneracao_salvar_regua'
 ]) then return; end if;
 raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501';
end $function$;

notify pgrst,'reload schema';
