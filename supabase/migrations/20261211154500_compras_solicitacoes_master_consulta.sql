-- Master ativo pode consultar as solicitações; não cria nem muda situação.
create or replace function erp.compras_solicitacoes_escopo() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 v_id uuid := auth.uid();
 v_filial text;
 v_filiais text[];
begin
 if v_id is null or not exists(select 1 from auth.users u where u.id=v_id
   and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then
   return null;
 end if;
 if erp.master_ativo() is true then
   return jsonb_build_object('perfil','master','filiais',array['AN','BDS','CG','CX','PG','RIO']);
 end if;
 select case s.loja_aprovada when 'Anastácio' then 'AN' when 'Bandeirantes' then 'BDS'
   when 'Campo Grande' then 'CG' when 'Coxim' then 'CX' when 'Pedro Gomes' then 'PG'
   when 'Rio Verde' then 'RIO' end into v_filial
 from erp.solicitacoes_acesso s
 join erp.acessos a on a.usuario_id=s.usuario_id and a.perfil='loja' and a.loja=s.loja_aprovada
 join erp.lojas_gerencia l on l.loja=s.loja_aprovada and l.ativa
 where s.usuario_id=v_id and s.status='aprovado' and s.cargo_aprovado='gerente_filial';
 if v_filial is not null then
   return jsonb_build_object('perfil','gerente','filiais',array[v_filial]);
 end if;
 v_filiais:=public.compras_minhas_filiais();
 if cardinality(v_filiais)>0 then
   return jsonb_build_object('perfil','comprador','filiais',case when 'REDE'=any(v_filiais)
     then array['AN','BDS','CG','CX','PG','RIO'] else v_filiais end);
 end if;
 return null;
end $$;

create or replace function public.compras_solicitacoes_listar(p_filial text default null,p_pagina int default 0)
returns table(id uuid,filial text,criado_em timestamptz,produto_cod text,produto text,quantidade numeric,motivo text,situacao text)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
declare v_scope jsonb:=erp.compras_solicitacoes_escopo();
begin
 if v_scope is null or (p_filial is not null and not ((v_scope->'filiais') ? p_filial)) then
   raise exception 'Filial não autorizada' using errcode='42501';
 end if;
 return query select r.id,r.filial,r.criado_em,r.produto_cod,r.produto,r.quantidade,r.motivo,r.situacao
 from erp.compras_solicitacoes_filiais r
 where ((v_scope->'filiais') ? r.filial) and (p_filial is null or r.filial=p_filial)
  and ((v_scope->>'perfil') in ('comprador','master') or r.criado_por=auth.uid())
 order by r.criado_em desc,r.id desc limit 51 offset (greatest(0,least(coalesce(p_pagina,0),100000))*50);
end $$;
