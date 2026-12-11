-- Run only in an isolated database after installing the migration and fixture identities.
set role authenticated;
do $$
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 if public.compras_solicitacoes_contexto() <> '{"perfil":"gerente","filiais":["CG"]}'::jsonb then raise exception 'gerente CG'; end if;
 if (select count(*) from public.compras_solicitacoes_produtos('Bovicalm'))<>1 then raise exception 'catálogo'; end if;
 begin
  perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000001','0001',0,'Teste sintético');
  raise exception 'aceitou quantidade zero';
 exception when invalid_parameter_value then null; end;
 begin
  perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000001','inválido',1,'Teste sintético');
  raise exception 'aceitou produto desconhecido';
 exception when invalid_parameter_value then null; end;
 perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000001','0001',1.25,'Teste sintético');
 perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000001','0001',1.25,'Teste sintético');
 if (select count(*) from public.compras_solicitacoes_listar('CG',0))<>1 then raise exception 'deduplicação'; end if;
 begin
  perform public.compras_solicitacoes_listar('RIO',0);
  raise exception 'gerente consultou outra filial';
 exception when insufficient_privilege then null; end;
 begin
  perform public.compras_solicitacoes_atualizar('10000000-0000-4000-8000-000000000001','ATENDIDA');
  raise exception 'gerente mudou status';
 exception when insufficient_privilege then null; end;

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if (select count(*) from public.compras_solicitacoes_listar(null,0))<>0 then raise exception 'gerente de Rio Verde viu Campo Grande'; end if;
 perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000002','0001',2,'Teste sintético em Rio Verde');

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 if (select count(*) from public.compras_solicitacoes_listar(null,0))<>2 then raise exception 'comprador REDE não viu a fila'; end if;
 if (select count(*) from public.compras_solicitacoes_listar('RIO',0))<>1 then raise exception 'filtro Rio Verde'; end if;
 begin
  perform public.compras_solicitacoes_criar('10000000-0000-4000-8000-000000000003','0001',1,'Teste sintético');
  raise exception 'comprador abriu solicitação indevida';
 exception when insufficient_privilege then null; end;
 if not public.compras_solicitacoes_atualizar('10000000-0000-4000-8000-000000000001','EM_ANALISE') then raise exception 'comprador não atualizou'; end if;
 if not public.compras_solicitacoes_atualizar('10000000-0000-4000-8000-000000000001','ATENDIDA') then raise exception 'comprador não atendeu'; end if;
 if public.compras_solicitacoes_atualizar('10000000-0000-4000-8000-000000000001','EM_ANALISE') then raise exception 'estado regrediu'; end if;

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 if (select count(*) from public.compras_solicitacoes_listar(null,0))<>1 then raise exception 'comprador CG viu outra filial'; end if;
 if public.compras_solicitacoes_atualizar('10000000-0000-4000-8000-000000000002','ATENDIDA') then raise exception 'comprador CG atualizou Rio Verde'; end if;
 begin
  perform * from erp.compras_solicitacoes_filiais;
  raise exception 'acesso direto à tabela';
 exception when insufficient_privilege then null; end;

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',true);
 if public.compras_solicitacoes_contexto() is not null then raise exception 'acesso sem papel'; end if;
 begin
  perform public.compras_solicitacoes_listar(null,0);
  raise exception 'sem papel viu a lista';
 exception when insufficient_privilege then null; end;

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000006',true);
 if public.compras_solicitacoes_contexto() is not null then raise exception 'conta bloqueada'; end if;
end $$;
reset role;
set role anon;
do $$ begin
 begin
  perform public.compras_solicitacoes_contexto();
  raise exception 'anon executou RPC';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
