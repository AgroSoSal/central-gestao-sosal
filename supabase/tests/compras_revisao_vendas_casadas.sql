set role authenticated;
do $$
declare dia date:=(now() at time zone 'America/Campo_Grande')::date-4; qty numeric;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 if public.compras_vc_contexto()->>'perfil' is distinct from 'comprador' then raise exception 'perfil comprador'; end if;
 if (select count(*) from public.compras_vc_listar(null,'PENDENTE',0))<>1 then raise exception 'detecção, filtro comercial ou corte futuro'; end if;
 if (select confianca from public.compras_vc_listar('CG','PENDENTE',0)) is distinct from 'ALTA' then raise exception 'confiança alta'; end if;
 begin perform public.compras_vc_listar('RIO','PENDENTE',0); raise exception 'leitura de outra filial'; exception when insufficient_privilege then null; end;
 begin perform public.compras_vc_revisar('RIO','0012',dia,'CONFIRMADA',1,''); raise exception 'escrita em outra filial'; exception when insufficient_privilege then null; end;
 begin perform public.compras_vc_revisar('CG','0012',dia,'CONFIRMADA',101,''); raise exception 'quantidade excessiva'; exception when invalid_parameter_value then null; end;
 begin perform public.compras_vc_revisar('CG','0014',dia,'CONFIRMADA',60,''); raise exception 'item sem suspeita'; exception when invalid_parameter_value then null; end;
 if not public.compras_vc_revisar('CG','0012',dia,'CONFIRMADA',55.250,'Parte da venda sob encomenda') then raise exception 'gravação parcial'; end if;
 if public.compras_vc_revisar('CG','0012',dia,'DESCARTADA',null,'') then raise exception 'duplicação'; end if;
 if (select count(*) from public.compras_vc_listar('CG','PENDENTE',0))<>0 then raise exception 'registro não saiu de pendentes'; end if;
 select qtd_confirmada into qty from public.compras_vc_listar('CG','CONFIRMADA',0);
 if qty is distinct from 55.250::numeric then raise exception 'quantidade parcial não preservada'; end if;
 begin perform * from erp.compras_vendas_casadas_revisoes; raise exception 'leitura direta de tabela'; exception when insufficient_privilege then null; end;

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if public.compras_vc_contexto()->>'perfil' is distinct from 'master' then raise exception 'perfil master'; end if;
 if (select count(*) from public.compras_vc_listar('RIO','PENDENTE',0))<>1 then raise exception 'consulta de rede'; end if;
 begin perform public.compras_vc_revisar('RIO','0012',dia,'DESCARTADA',null,''); raise exception 'master editou'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 if public.compras_vc_contexto() is not null then raise exception 'perfil geral recebeu acesso'; end if;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform public.compras_vc_contexto(); raise exception 'anônimo executou RPC'; exception when insufficient_privilege then null; end;
end $$;
reset role;
