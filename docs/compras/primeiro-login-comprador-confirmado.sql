create function public.compras_concluir_primeiro_login() returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists (
   select 1 from erp.cadastros_autorizados c join auth.users u on u.id=c.usuario_id and lower(u.email)=c.email
   where c.usuario_id=auth.uid() and c.area='compras' and c.status in ('confirmacao','ativado')
     and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 ) then return false; end if;
 perform public.erp_cadastro_ativar();
 return erp.comprador_piloto_ativo() is true;
end $$;
revoke all on function public.compras_concluir_primeiro_login() from public, anon;
grant execute on function public.compras_concluir_primeiro_login() to authenticated;
notify pgrst,'reload schema';