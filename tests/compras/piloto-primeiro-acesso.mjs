import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
const { PGlite }=await import(process.env.SOSAL_TEST_PGLITE??"@electric-sql/pglite")
const db=new PGlite()
const admin="00000000-0000-4000-8000-000000000001"
const buyer="00000000-0000-4000-8000-000000000002"
const outsider="00000000-0000-4000-8000-000000000003"
const email="pessoa@agrososal.com.br"
const q=(sql,args=[])=>db.query(sql,args)
const actor=id=>q("select set_config('fixture.uid',$1,false)",[id])
const invite=()=>q("select public.erp_cadastro_comprador_criar($1,'Comprador piloto') v",[email])
const state=async()=> (await q("select public.erp_acesso_estado() v")).rows[0].v
try {
await db.exec(`
create schema auth;
create schema erp;
create role anon;
create role authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
create table auth.users(id uuid primary key,email text not null,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');
create table public.profiles(id uuid primary key,email text,role text,ativo boolean,filial_padrao text);
create table erp.solicitacoes_acesso(usuario_id uuid primary key,nome text,cargo text,loja text,linha integer,status text,decidido_em timestamptz,decidido_por uuid,cargo_aprovado text,loja_aprovada text,linha_aprovada integer);
create table erp.cadastros_autorizados(email text primary key,nome text,cargo text,loja text,linha integer,status text default 'pendente',expira_em timestamptz,codigo_hash bytea,usuario_id uuid,criado_por uuid,criado_em timestamptz default now(),atualizado_em timestamptz);
create table erp.lojas_gerencia(loja text,filial text,ativa boolean);
create table erp.linhas_gerencia(linha integer,nome text,ativa boolean);
create table erp.acessos(usuario_id uuid,perfil text,loja text,linha integer);
create function erp.admin_usuarios_ativo() returns boolean language sql stable as $$select coalesce(auth.uid()='00000000-0000-4000-8000-000000000001',false)$$;
create function erp.master_ativo() returns boolean language sql stable as $$select erp.admin_usuarios_ativo()$$;
create function public.erp_remuneracao_catalogo() returns jsonb language sql stable as $$select '{}'::jsonb$$;
create function public.erp_acesso_estado() returns jsonb language sql stable as $$select '{}'::jsonb$$;
create function public.erp_cadastro_criar(p_email text,p_nome text,p_cargo text,p_loja text,p_linha integer) returns jsonb language plpgsql security definer set search_path=pg_catalog as $f$

declare e text:=lower(btrim(p_email)); codigo text:=gen_random_uuid()::text; vence timestamptz:=now()+interval '7 days';
begin
 if not erp.admin_usuarios_ativo() then raise exception 'Acesso negado' using errcode='42501'; end if;
 if e is null or length(e)>254 or e !~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$' or p_nome is null or length(btrim(p_nome)) not between 2 and 120 or p_cargo is null or p_cargo not in ('gerente_filial','gerente_linha','vendedor','outro','diretoria') then raise exception 'Dados inválidos' using errcode='22023'; end if;
 if p_cargo in ('gerente_filial','vendedor') then
  if p_linha is not null or not exists(select 1 from erp.lojas_gerencia where loja=p_loja and ativa) then raise exception 'Filial inválida' using errcode='22023'; end if;
 elsif p_cargo='gerente_linha' then
  if p_loja is not null or not exists(select 1 from erp.linhas_gerencia where linha=p_linha and ativa) then raise exception 'Linha inválida' using errcode='22023'; end if;
 elsif p_loja is not null or p_linha is not null then raise exception 'Escopo inválido' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(e,481));
 if exists(select 1 from auth.users where lower(email)=e) then raise exception 'Conta já existente; utilize a gestão de acessos' using errcode='23505'; end if;
 insert into erp.cadastros_autorizados(email,nome,cargo,loja,linha,codigo_hash,expira_em,criado_por)
 values(e,btrim(p_nome),p_cargo,p_loja,p_linha,sha256(convert_to(codigo,'UTF8')),vence,auth.uid())
 on conflict(email) do update set nome=excluded.nome,cargo=excluded.cargo,loja=excluded.loja,linha=excluded.linha,status='pendente',codigo_hash=excluded.codigo_hash,expira_em=excluded.expira_em,usuario_id=null,atualizado_em=now()
 where erp.cadastros_autorizados.status in ('pendente','revogado') and erp.cadastros_autorizados.usuario_id is null;
 if not found then raise exception 'Cadastro já ativado ou aguardando confirmação' using errcode='23505'; end if;
 return jsonb_build_object('email',e,'codigo',codigo,'expira_em',vence);
end 
$f$;
create function erp.validar_nova_conta() returns trigger language plpgsql security definer set search_path=pg_catalog as $f$

declare e text:=lower(btrim(new.email)); codigo text:=new.raw_user_meta_data->>'erp_activation_code';
begin
 if e is null or codigo is null or length(codigo)<>36 then raise exception 'Cadastro não autorizado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(e,481));
 update erp.cadastros_autorizados set usuario_id=new.id,status='confirmacao',codigo_hash=null,atualizado_em=now()
 where email=e and status='pendente' and usuario_id is null and expira_em>now() and codigo_hash=sha256(convert_to(codigo,'UTF8'));
 if not found then raise exception 'Cadastro não autorizado' using errcode='42501'; end if;
 new.raw_user_meta_data:=new.raw_user_meta_data-'erp_activation_code';
 return new;
end 
$f$;
create trigger erp_validar_nova_conta before insert on auth.users for each row execute function erp.validar_nova_conta();
`)
await db.exec(await readFile(new URL("../../docs/compras/primeiro-acesso-compras-piloto.sql",import.meta.url),"utf8"))
await actor(admin)
await assert.rejects(invite(),e=>e.code==="42501")
await q("update erp.compras_liberacao_implantacao set habilitado=true")
await assert.rejects(q("select public.erp_cadastro_comprador_criar('pessoa@example.invalid','Comprador')"),e=>e.code==="22023")
await actor(outsider)
await assert.rejects(invite(),e=>e.code==="42501")
await actor(admin)
const {codigo}=(await invite()).rows[0].v
assert.equal(codigo.length,36)
const signup=(id,address,code)=>q("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,jsonb_build_object('erp_activation_code',$3::text))",[id,address,code])
await assert.rejects(signup(outsider,"outra@agrososal.com.br",codigo),e=>e.code==="42501")
await assert.rejects(signup(outsider,email,"00000000-0000-4000-8000-000000000009"),e=>e.code==="42501")
await signup(buyer,email,codigo)
assert.deepEqual((await q("select raw_user_meta_data from auth.users where id=$1",[buyer])).rows[0].raw_user_meta_data,{})
await actor(buyer)
await assert.rejects(q("select public.erp_cadastro_ativar()"),e=>e.code==="42501")
await q("update auth.users set email_confirmed_at=now() where id=$1",[buyer])
assert.equal((await state()).compras_piloto_ativo,false)
await q("select public.erp_cadastro_ativar()")
assert.equal((await state()).compras_piloto_ativo,true)
assert.equal((await state()).master,false)
assert.equal((await q("select count(*)::int n from public.profiles")).rows[0].n,0)
assert.equal((await q("select count(*)::int n from erp.acessos")).rows[0].n,0)
await actor(admin)
await q("select public.erp_cadastro_cancelar($1)",[email])
await actor(buyer)
assert.equal((await state()).compras_piloto_ativo,false)
await assert.rejects(q("select public.erp_cadastro_ativar()"),e=>e.code==="42501")
console.log("Piloto SQL: convite, código incorreto, confirmação, ativação sem perfil, revogação e flag OFF validados.")
}finally{await db.close()}
