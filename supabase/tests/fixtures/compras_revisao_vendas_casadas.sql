-- Empty test database only. All identities and units are synthetic.
create role anon; create role authenticated;
create schema auth; create schema erp; create schema painel;
grant usage on schema erp to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid,email_confirmed_at timestamptz,banned_until timestamptz);
insert into auth.users values
 ('00000000-0000-4000-8000-000000000001',now(),null),
 ('00000000-0000-4000-8000-000000000002',now(),null),
 ('00000000-0000-4000-8000-000000000003',now(),null);
create function erp.master_ativo() returns boolean language sql stable as $$
 select auth.uid()='00000000-0000-4000-8000-000000000002'::uuid
$$;
create function public.compras_minhas_filiais() returns text[] language sql stable as $$
 select case when auth.uid()='00000000-0000-4000-8000-000000000001'::uuid then array['CG'] else array[]::text[] end
$$;
create table painel.produtos(produto_cod text, descricao text, grupo_subgrupo text);
insert into painel.produtos values ('0012','Carga de teste','4.PASTAGEM / ADUBOS'),('0013','MP de teste','1.LINHA NUTRIÇÃO / MATERIA PRIMA'),('0014','Sem par','4.PASTAGEM / ADUBOS'),('0015','Compra futura','4.PASTAGEM / ADUBOS');
create table painel.vendas(filial text,data date,produto_cod text,visao text,dev bool,qtde numeric,vda_bruta numeric);
create table painel.compras(filial text,data date,produto_cod text,tipo text,dev bool,operacao text,qtde numeric);
create view erp.data_teste as select (now() at time zone 'America/Campo_Grande')::date as hoje;
insert into painel.vendas select f,hoje-10,'0012','vendido',false,10,900 from erp.data_teste cross join (values('CG'),('RIO')) x(f);
insert into painel.vendas select f,hoje-4,'0012','vendido',false,100,20000 from erp.data_teste cross join (values('CG'),('RIO')) x(f);
insert into painel.vendas select 'CG',hoje-4,p,'vendido',false,100,20000 from erp.data_teste cross join (values('0013'),('0014'),('0015')) x(p);
insert into painel.compras select f,hoje-3,'0012','cpa',false,'COMPRA DE MERCADORIA',98 from erp.data_teste cross join (values('CG'),('RIO')) x(f);
insert into painel.compras select 'CG',hoje-3,'0013','cpa',false,'COMPRA DE MERCADORIA',98 from erp.data_teste;
insert into painel.compras select 'CG',hoje+1,'0015','cpa',false,'COMPRA DE MERCADORIA',100 from erp.data_teste;
