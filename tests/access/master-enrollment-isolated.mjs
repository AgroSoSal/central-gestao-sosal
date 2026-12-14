import assert from "node:assert/strict"
import {mkdtemp,readFile,rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"
import {createServer} from "node:net"
if(!process.env.MASTER_TEST_PG_MODULE) throw Error("MASTER_TEST_PG_MODULE required")
const {default:EmbeddedPostgres}=await import(pathToFileURL(process.env.MASTER_TEST_PG_MODULE))
const dir=await mkdtemp(join(tmpdir(),"master-enrollment-"))
const socket=createServer()
await new Promise(resolve=>socket.listen(0,"127.0.0.1",resolve))
const port=socket.address().port
await new Promise(resolve=>socket.close(resolve))
const pg=new EmbeddedPostgres({databaseDir:join(dir,"db"),user:"postgres",password:"local-tests-only",port,persistent:false,postgresFlags:["-c","unix_socket_directories=","-h","127.0.0.1"],onLog:()=>{}})
const admin="00000000-0000-4000-8000-000000000001", other="00000000-0000-4000-8000-000000000002", recipient="00000000-0000-4000-8000-000000000003"
let c, running=false
try{
 await pg.initialise();await pg.start();running=true;c=pg.getPgClient();await c.connect()
 await c.query(`
 create role anon; create role authenticated;
 create schema auth; create schema erp;
 create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.user',true),'')::uuid $$;
 create table auth.users(id uuid primary key,email text not null,email_confirmed_at timestamptz,banned_until timestamptz);
 create table public.profiles(id uuid primary key references auth.users, email text,role text,ativo boolean,atualizado_em timestamptz default now());
 create table erp.cadastros_autorizados(email text primary key,nome text,cargo text,area text,status text,usuario_id uuid,expira_em timestamptz,codigo_hash bytea,atualizado_em timestamptz default now());
 create function erp.admin_usuarios_ativo() returns boolean language sql stable as $$select auth.uid()='${admin}'::uuid and exists(select 1 from public.profiles where id=auth.uid() and ativo and role='master')$$;
 create function public.erp_cadastro_criar(p_email text,p_nome text,p_cargo text,p_loja text,p_linha integer) returns jsonb language plpgsql as $$
 begin
  insert into erp.cadastros_autorizados(email,nome,cargo,status,expira_em) values(p_email,p_nome,p_cargo,'pendente',now()+interval '7 days')
  on conflict(email) do update set status='pendente',expira_em=now()+interval '7 days';
  return jsonb_build_object('codigo','00000000-0000-4000-8000-000000000040','expira_em',now()+interval '7 days');
 end $$;
 create function public.erp_cadastro_cancelar(p_email text) returns void language sql as $$update erp.cadastros_autorizados set status='revogado' where email=p_email$$;
 insert into auth.users values ('${admin}','admin@agrososal.com.br',now(),null),('${other}','outro@agrososal.com.br',now(),null);
 insert into public.profiles(id,email,role,ativo) select id,email,'master',true from auth.users;
 `)
 await c.query(await readFile("supabase/migrations/20261214190500_cadastro_master_titular.sql","utf8"))
 const who=async(id)=>{await c.query("reset role");await c.query("select set_config('test.user',$1,false)",[id]);await c.query("set role authenticated")}
 const target="direcao@agrososal.com.br"
 const prep=async(email=target)=> (await c.query("select public.erp_master_preparar($1,'Direção Teste') r",[email])).rows[0].r
 const decide=async(id,op="liberar")=>(await c.query("select public.erp_master_decidir($1,$2)",[id,op]))
 await who(other)
 await assert.rejects(prep(),{code:"42501"})
 await assert.rejects(c.query("select public.erp_master_listar()"),{code:"42501"})
 await assert.rejects(c.query("select * from erp.master_cadastros"),{code:"42501"})
 await who(admin)
 await assert.rejects(prep("pessoal@example.com"),{code:"22023"})
 await assert.rejects(prep("admin@agrososal.com.br"),{code:"22023"})
 const draft=await prep()
 assert.equal(typeof draft.codigo,"string")
 await assert.rejects(decide(draft.id),{code:"22023"})
 await c.query("reset role")
 await c.query("insert into auth.users values ($1,$2,null,null)",[recipient,target])
 await c.query("update erp.cadastros_autorizados set usuario_id=$1,status='confirmacao' where email=$2",[recipient,target])
 await who(admin)
 await assert.rejects(decide(draft.id),{code:"22023"})
 await c.query("reset role")
 await c.query("update auth.users set email_confirmed_at=now() where id=$1",[recipient])
 await c.query("insert into public.profiles(id,email,role,ativo) values($1,$2,'consulta',true)",[recipient,target])
 await c.query("update erp.cadastros_autorizados set status='ativado' where email=$1",[target])
 await who(admin); await decide(draft.id)
 await c.query("reset role")
 assert.equal((await c.query("select role from public.profiles where id=$1",[recipient])).rows[0].role,"master")
 await who(recipient)
 await assert.rejects(prep("segundo@agrososal.com.br"),{code:"42501"})
 await assert.rejects(decide(draft.id,"revogar"),{code:"42501"})
 await who(admin);await decide(draft.id,"revogar")
 await c.query("reset role")
 assert.equal((await c.query("select role from public.profiles where id=$1",[recipient])).rows[0].role,"consulta")
 assert.equal((await c.query("select count(*)::int n from erp.master_acesso_eventos where cadastro_id=$1",[draft.id])).rows[0].n,3)
 await who(admin)
 const cancelled=await prep("cancelado@agrososal.com.br")
 await decide(cancelled.id,"cancelar")
 await assert.rejects(decide(cancelled.id),{code:"22023"})
 console.log("PASS: titular exclusivo, e-mail corporativo, confirmação obrigatória, promoção, outro Master bloqueado, revogação e auditoria.")
}finally{
 if(c)await c.end().catch(()=>{});if(running)await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true});
}
