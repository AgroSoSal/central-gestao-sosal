-- Piloto de primeiro acesso: flag inicialmente desligada; nenhum perfil operacional é concedido.
begin;
alter table erp.cadastros_autorizados
 add column if not exists area text check (area is null or (area='compras' and cargo='outro'));

create table if not exists erp.compras_liberacao_implantacao(
 unica boolean primary key default true check(unica),
 habilitado boolean not null default false
);
alter table erp.compras_liberacao_implantacao enable row level security;
revoke all on erp.compras_liberacao_implantacao from public, anon, authenticated;
insert into erp.compras_liberacao_implantacao(unica,habilitado)
 values(true,false) on conflict(unica) do nothing;

create or replace function erp.compras_implantacao_ativa() returns boolean
language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from erp.compras_liberacao_implantacao where unica and habilitado)
$$;
revoke all on function erp.compras_implantacao_ativa() from public, anon, authenticated;

create or replace function erp.comprador_piloto_ativo() returns boolean
language sql stable set search_path=pg_catalog as $$
 select erp.compras_implantacao_ativa() and exists(
  select 1 from erp.cadastros_autorizados c
  join auth.users u on u.id=c.usuario_id and lower(u.email)=c.email
  where u.id=(select auth.uid()) and u.email_confirmed_at is not null
    and c.email ~ '^[^@[:space:]]+@agrososal[.]com[.]br$'
    and c.area='compras' and c.cargo='outro' and c.status='ativado'
    and not exists(select 1 from public.profiles p where p.id=u.id)
 )
$$;
revoke all on function erp.comprador_piloto_ativo() from public, anon, authenticated;

create or replace function erp.cadastro_compras_ciclo() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
 if new.status='pendente' and new.codigo_hash is distinct from old.codigo_hash then
  new.area:=null;
 end if;
 if new.area='compras' and new.status='ativado' and old.status is distinct from new.status
    and (new.expira_em is null or new.expira_em<=now() or not erp.compras_implantacao_ativa()) then
  raise exception 'Convite de Compras indisponível ou expirado' using errcode='42501';
 end if;
 return new;
end
$$;
revoke all on function erp.cadastro_compras_ciclo() from public, anon, authenticated;
drop trigger if exists cadastro_compras_ciclo on erp.cadastros_autorizados;
create trigger cadastro_compras_ciclo before update on erp.cadastros_autorizados
 for each row execute function erp.cadastro_compras_ciclo();

create or replace function public.erp_cadastro_comprador_criar(p_email text,p_nome text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare e text:=lower(btrim(p_email)); convite jsonb;
begin
 if not coalesce(erp.admin_usuarios_ativo(),false) or not erp.compras_implantacao_ativa() then
  raise exception 'Cadastro de Compras não disponível' using errcode='42501';
 end if;
 if e is null or length(e)>254 or e !~ '^[^@[:space:]]+@agrososal[.]com[.]br$' then
  raise exception 'Use um e-mail corporativo da Só Sal' using errcode='22023';
 end if;
 -- Conserva as garantias já existentes: titular, lock por e-mail, duplicidade,
 -- código com hash, expiração, e nenhuma permissão de remuneração no cargo outro.
 convite:=public.erp_cadastro_criar(e,p_nome,'outro',null,null);
 update erp.cadastros_autorizados set area='compras',atualizado_em=now()
 where email=e and status='pendente' and cargo='outro' and usuario_id is null;
 if not found then raise exception 'Convite de Compras não gravado' using errcode='22023'; end if;
 return convite;
end
$$;
revoke all on function public.erp_cadastro_comprador_criar(text,text) from public, anon, authenticated;
grant execute on function public.erp_cadastro_comprador_criar(text,text) to authenticated;

create or replace function public.erp_acesso_estado() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$

declare s jsonb; master boolean; catalogo jsonb; pode_escolher boolean;
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null) then raise exception 'Conta não confirmada' using errcode='42501'; end if;
 select to_jsonb(x)-'decidido_por' into s from erp.solicitacoes_acesso x where usuario_id=auth.uid();
 master:=erp.master_ativo();
 catalogo:=public.erp_remuneracao_catalogo();
 pode_escolher:=master or s is null or s->>'status'='rejeitado';
 return jsonb_build_object('master',master,'admin_usuarios',erp.admin_usuarios_ativo(),
 'cadastro_compras_disponivel',erp.compras_implantacao_ativa(), 'compras_piloto_ativo',erp.comprador_piloto_ativo(),'solicitacao',s,'catalogo',catalogo,
 'lojas',case when pode_escolher then coalesce((select jsonb_agg(loja order by loja) from erp.lojas_gerencia where ativa),'[]'::jsonb) else '[]'::jsonb end,
 'linhas',case when pode_escolher then coalesce((select jsonb_agg(jsonb_build_object('id',linha,'nome',nome) order by linha) from erp.linhas_gerencia where ativa),'[]'::jsonb) else '[]'::jsonb end);
end 
$$;

create or replace function public.erp_cadastro_ativar() returns void
language plpgsql security definer set search_path=pg_catalog as $$

declare c erp.cadastros_autorizados; e text; filial text; perfil text;
begin
 if auth.uid() is null or erp.master_ativo() then raise exception 'Acesso negado' using errcode='42501'; end if;
 select lower(email) into e from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if e is null then raise exception 'Confirme seu e-mail' using errcode='42501'; end if;
 select * into c from erp.cadastros_autorizados where email=e and usuario_id=auth.uid() for update;
 if not found or c.status not in ('confirmacao','ativado') then raise exception 'Cadastro não autorizado ou cancelado' using errcode='42501'; end if;
 if c.status='ativado' then return; end if;
 if c.area='compras' then
   if exists(select 1 from public.profiles p where p.id=auth.uid()) then
     raise exception 'Conta já vinculada a outro perfil' using errcode='42501';
   end if;
   update erp.cadastros_autorizados set status='ativado',atualizado_em=now() where email=e;
   return;
 end if;
 if c.cargo in ('gerente_filial','vendedor') then select l.filial into filial from erp.lojas_gerencia l where l.loja=c.loja and l.ativa; if filial is null then raise exception 'Filial inativa' using errcode='22023'; end if;
 elsif c.cargo='gerente_linha' and not exists(select 1 from erp.linhas_gerencia where linha=c.linha and ativa) then raise exception 'Linha inativa' using errcode='22023'; end if;
 perfil:=case when c.cargo in ('gerente_filial','gerente_linha','diretoria') then 'gerente' else 'consulta' end;
 insert into public.profiles(id,email,role,ativo,filial_padrao) values(auth.uid(),e,perfil,true,filial);
 insert into erp.solicitacoes_acesso(usuario_id,nome,cargo,loja,linha,status,decidido_em,decidido_por,cargo_aprovado,loja_aprovada,linha_aprovada) values(auth.uid(),c.nome,c.cargo,c.loja,c.linha,'aprovado',c.criado_em,c.criado_por,c.cargo,c.loja,c.linha);
 if c.cargo='gerente_filial' then insert into erp.acessos values(auth.uid(),'loja',c.loja,null);
 elsif c.cargo='gerente_linha' then insert into erp.acessos values(auth.uid(),'linha',null,c.linha);
 elsif c.cargo='diretoria' then insert into erp.acessos values(auth.uid(),'diretoria',null,null); end if;
 update erp.cadastros_autorizados set status='ativado',atualizado_em=now() where email=e;
end 
$$;

create or replace function public.erp_cadastro_cancelar(p_email text) returns void
language plpgsql security definer set search_path=pg_catalog as $$

begin
 if not erp.admin_usuarios_ativo() then raise exception 'Acesso negado' using errcode='42501'; end if;
 update erp.cadastros_autorizados set status='revogado',codigo_hash=null,atualizado_em=now() where email=lower(btrim(p_email)) and (status in ('pendente','confirmacao') or (area='compras' and status='ativado'));
 if not found then raise exception 'Cadastro não disponível para cancelamento' using errcode='22023'; end if;
end 
$$;

commit;
