-- Synthetic identities. Apply only to an empty, isolated test database.
create role anon; create role authenticated;
create schema auth; create schema erp; create schema painel;
grant usage on schema erp to authenticated;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table erp.solicitacoes_acesso(usuario_id uuid,loja_aprovada text,status text,cargo_aprovado text);
create table erp.acessos(usuario_id uuid,perfil text,loja text);
create table erp.lojas_gerencia(loja text,ativa bool);
create table painel.produtos(produto_cod text,descricao text);
insert into auth.users select ('00000000-0000-4000-8000-00000000000'||i)::uuid,now(),case when i=6 then now()+interval '1 day' end from generate_series(1,6) as g(i);
insert into erp.solicitacoes_acesso values
 ('00000000-0000-4000-8000-000000000001','Campo Grande','aprovado','gerente_filial'),
 ('00000000-0000-4000-8000-000000000002','Rio Verde','aprovado','gerente_filial'),
 ('00000000-0000-4000-8000-000000000005','Campo Grande','pendente','gerente_filial'),
 ('00000000-0000-4000-8000-000000000006','Campo Grande','aprovado','gerente_filial');
insert into erp.acessos select usuario_id,'loja',loja_aprovada from erp.solicitacoes_acesso;
insert into erp.lojas_gerencia values ('Campo Grande',true),('Rio Verde',true);
insert into painel.produtos values ('0001','Bovicalm de teste');
create function public.compras_minhas_filiais() returns text[] language sql stable as $$
 select case auth.uid()::text when '00000000-0000-4000-8000-000000000003' then array['REDE']
 when '00000000-0000-4000-8000-000000000004' then array['CG'] else array[]::text[] end
$$;
insert into auth.users values ('00000000-0000-4000-8000-000000000007',now(),null),
 ('00000000-0000-4000-8000-000000000008',now(),now()+interval '1 day');
create table public.profiles(id uuid primary key,ativo boolean,role text);
insert into public.profiles values ('00000000-0000-4000-8000-000000000007',true,'master'),
 ('00000000-0000-4000-8000-000000000008',true,'master');
create function erp.master_ativo() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and p.ativo and p.role='master' and u.email_confirmed_at is not null)
$$;
