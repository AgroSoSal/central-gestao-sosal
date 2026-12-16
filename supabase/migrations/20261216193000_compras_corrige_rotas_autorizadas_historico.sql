begin;
do $check$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.erp_restringir_api_funcionario()'))) is distinct from 'b89ea71182522a71e8affb77f195077a' then
  raise exception 'Base do controle de Compras mudou';
 end if;
end $check$;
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
     if caminho='/rpc/compras_siscom_digitacao_registrar' and painel.compras_siscom_conferente_ativo() is true then return; end if;
     if caminho=any(array[
       '/rpc/compras_pedidos_web_historico',
       '/rpc/compras_comprador_alterar_pendente',
       '/rpc/compras_ultimas_compras_rede',
       '/rpc/compras_comprador_catalogo',
       '/rpc/compras_buscar_fornecedores_siscom',
       '/rpc/compras_enderecos_entrega',
       '/rpc/compras_rascunho_preparo',
       '/rpc/compras_numeros_portal',
       '/rpc/compras_pedido_web_ficha',
       '/rpc/compras_indicadores_item',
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
 if caminho='/rpc/erp_convidar_comprador_operacional' and erp.pode_convidar_comprador_operacional() is true then return; end if;
 if auth.uid() is not null and caminho=any(array[
 '/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/erp_remuneracao_catalogo','/rpc/erp_remuneracao_previa','/rpc/erp_remuneracao_analise','/rpc/erp_remuneracao_fechamentos','/rpc/erp_remuneracao_rotativo','/rpc/erp_remuneracao_operacao','/rpc/erp_remuneracao_resumo','/rpc/erp_remuneracao_configuracao','/rpc/erp_remuneracao_salvar_meta','/rpc/erp_remuneracao_salvar_dde','/rpc/erp_remuneracao_salvar_item','/rpc/erp_remuneracao_salvar_regua'
 ]) then return; end if;
 raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501';
end $function$;
commit;
