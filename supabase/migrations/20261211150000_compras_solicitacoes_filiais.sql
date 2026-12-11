create table erp.compras_solicitacoes_filiais (
 id uuid primary key default gen_random_uuid(),
 filial text not null check(filial in ('AN','BDS','CG','CX','PG','RIO')),
 criado_por uuid not null,
 criado_em timestamptz not null default now(),
 produto_cod text not null,
 produto text not null,
 quantidade numeric(10,3) not null check(quantidade > 0 and quantidade <= 1000000),
 motivo text not null check(length(motivo) between 1 and 500),
 situacao text not null default 'NOVA' check(situacao in ('NOVA','EM_ANALISE','ATENDIDA')),
 atualizado_em timestamptz,
 atualizado_por uuid
);
alter table erp.compras_solicitacoes_filiais enable row level security;
revoke all on erp.compras_solicitacoes_filiais from public, anon, authenticated;
create index compras_solicitacoes_filiais_autor_data on erp.compras_solicitacoes_filiais(criado_por, criado_em desc);
create index compras_solicitacoes_filiais_filial_data on erp.compras_solicitacoes_filiais(filial, criado_em desc);

create function erp.compras_solicitacoes_escopo() returns jsonb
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
revoke all on function erp.compras_solicitacoes_escopo() from public, anon, authenticated;

create function public.compras_solicitacoes_contexto() returns jsonb
language sql stable security definer set search_path='' as $$
 select erp.compras_solicitacoes_escopo()
$$;

create function public.compras_solicitacoes_produtos(p_busca text)
returns table(codigo text, nome text)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
declare v_busca text:=btrim(coalesce(p_busca,''));
begin
 if (erp.compras_solicitacoes_escopo()->>'perfil') is distinct from 'gerente' then
  raise exception 'Acesso não autorizado' using errcode='42501';
 end if;
 if length(v_busca) not between 2 and 80 then return; end if;
 return query select p.produto_cod,coalesce(nullif(btrim(p.descricao),''),p.produto_cod)
  from painel.produtos p where p.produto_cod=v_busca or starts_with(lower(p.produto_cod),lower(v_busca))
   or strpos(lower(p.descricao),lower(v_busca))>0
  order by (p.produto_cod=v_busca) desc,p.descricao,p.produto_cod limit 40;
end $$;

create function public.compras_solicitacoes_criar(p_id uuid,p_codigo text,p_quantidade numeric,p_motivo text)
returns uuid
language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare
 v_scope jsonb:=erp.compras_solicitacoes_escopo();
 v_filial text:=v_scope->'filiais'->>0;
 v_nome text;
 v_motivo text:=btrim(coalesce(p_motivo,''));
 v_id uuid;
begin
 if (v_scope->>'perfil') is distinct from 'gerente' or v_filial is null then
  raise exception 'Acesso não autorizado' using errcode='42501';
 end if;
 if p_id is null or p_codigo is null or length(p_codigo) not between 1 and 80
    or p_quantidade is null or not (p_quantidade>0 and p_quantidade<=1000000)
    or scale(p_quantidade)>3 or length(v_motivo) not between 1 and 500 then
  raise exception 'Dados inválidos' using errcode='22023';
 end if;
 select coalesce(nullif(btrim(p.descricao),''),p.produto_cod) into v_nome
 from painel.produtos p where p.produto_cod=p_codigo;
 if v_nome is null then raise exception 'Produto não encontrado' using errcode='22023'; end if;
 insert into erp.compras_solicitacoes_filiais(id,filial,criado_por,produto_cod,produto,quantidade,motivo)
 values(p_id,v_filial,auth.uid(),p_codigo,v_nome,p_quantidade,v_motivo)
 on conflict(id) do nothing returning id into v_id;
 if v_id is null then
  select r.id into v_id from erp.compras_solicitacoes_filiais r where r.id=p_id
    and r.criado_por=auth.uid() and r.filial=v_filial and r.produto_cod=p_codigo
    and r.quantidade=p_quantidade and r.motivo=v_motivo;
 end if;
 if v_id is null then raise exception 'Solicitação indisponível' using errcode='22023'; end if;
 return v_id;
end $$;

create function public.compras_solicitacoes_listar(p_filial text default null,p_pagina int default 0)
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
  and (v_scope->>'perfil'='comprador' or r.criado_por=auth.uid())
 order by r.criado_em desc,r.id desc limit 51 offset (greatest(0,least(coalesce(p_pagina,0),100000))*50);
end $$;

create function public.compras_solicitacoes_atualizar(p_id uuid,p_estado text) returns boolean
language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare v_scope jsonb:=erp.compras_solicitacoes_escopo();
begin
 if (v_scope->>'perfil') is distinct from 'comprador' then
  raise exception 'Acesso não autorizado' using errcode='42501';
 end if;
 if p_estado is null or p_estado not in ('EM_ANALISE','ATENDIDA') then
  raise exception 'Situação inválida' using errcode='22023';
 end if;
 update erp.compras_solicitacoes_filiais r set situacao=p_estado,atualizado_em=now(),atualizado_por=auth.uid()
 where r.id=p_id and ((v_scope->'filiais') ? r.filial)
   and (r.situacao='NOVA' or (r.situacao='EM_ANALISE' and p_estado='ATENDIDA'));
 return found;
end $$;

revoke all on function public.compras_solicitacoes_contexto(),public.compras_solicitacoes_produtos(text),
 public.compras_solicitacoes_criar(uuid,text,numeric,text),public.compras_solicitacoes_listar(text,int),
 public.compras_solicitacoes_atualizar(uuid,text) from public,anon,authenticated;
grant execute on function public.compras_solicitacoes_contexto(),public.compras_solicitacoes_produtos(text),
 public.compras_solicitacoes_criar(uuid,text,numeric,text),public.compras_solicitacoes_listar(text,int),
 public.compras_solicitacoes_atualizar(uuid,text) to authenticated;
