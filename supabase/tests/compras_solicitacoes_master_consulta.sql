-- Run after the original isolated tests populate two synthetic requests.
set role authenticated;
do $$
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
 if public.compras_solicitacoes_contexto()->>'perfil' is distinct from 'master' then raise exception 'master não reconhecido'; end if;
 if (select count(*) from public.compras_solicitacoes_listar(null,0))<>2 then raise exception 'master não viu a rede'; end if;
 if (select count(*) from public.compras_solicitacoes_listar('RIO',0))<>1 then raise exception 'master não filtrou filial'; end if;
 begin
  perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000007','0001',1,'Teste sintético');
  raise exception 'master gravou solicitação';
 exception when insufficient_privilege then null; end;
 begin
  perform public.compras_solicitacoes_atualizar('10000000-0000-4000-8000-000000000002','ATENDIDA');
  raise exception 'master mudou situação';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000008',true);
 if public.compras_solicitacoes_contexto() is not null then raise exception 'master bloqueado obteve acesso'; end if;
end $$;
reset role;
