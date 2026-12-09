// Requires @electric-sql/pglite (PGLITE_MODULE may point to a separate test install).
import assert from "node:assert/strict"
import {createHmac,randomUUID} from "node:crypto"
import {readFileSync} from "node:fs"
const packagePath=process.env.PGLITE_MODULE??"@electric-sql/pglite"
const {PGlite}=await import(packagePath)
const {pgcrypto}=await import(process.env.PGLITE_CRYPTO_MODULE??"@electric-sql/pglite/contrib/pgcrypto")
const db=new PGlite({extensions:{pgcrypto}})
const key="a".repeat(64),actor=randomUUID(),stranger=randomUUID()
await db.exec(`
create role authenticated; create role anon;
create schema extensions; create extension pgcrypto with schema extensions;
create schema painel; create schema auth; create schema vault;
create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
create table public.profiles(id uuid,role text,ativo boolean);
insert into public.profiles values ('${actor}','master',true);
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values ('sosal_internal_order_hmac','${key}');
create table public.compras_cotacao_rascunhos(id bigint generated always as identity primary key,filial text,total numeric,itens jsonb);
create table painel.gestao_pedido_revisoes(id bigint generated always as identity primary key,cotacao_id bigint,estado text);
create table painel.gestao_pedido_interno(id bigint generated always as identity primary key,cotacao_id bigint,revisao_id bigint,total numeric,itens jsonb);
create table painel.reserva_teste(id bigint); create table painel.siscom_teste(id bigint);
create function public.fn_compras_salvar_cotacao_rascunho(p_filial text,p_itens jsonb,p_obs text) returns bigint language sql as $$
 insert into public.compras_cotacao_rascunhos(filial,total,itens)
 values(p_filial,(select sum(round((x->>'custo_unitario')::numeric*(x->>'quantidade')::numeric*(1-(x->>'desconto_percentual')::numeric/100),2)) from jsonb_array_elements(p_itens) x),p_itens)
 returning id $$;
create function public.fn_gestao_pedido_revisao_registrar(p_id bigint,p_rev bigint,p_acao text,p_motivo text) returns bigint language sql as $$
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado) values(p_id,p_acao) returning id $$;
create function public.fn_gestao_pedido_interno_gravar(p_id bigint,p_rev bigint,p_motivo text) returns bigint language sql as $$
 insert into painel.gestao_pedido_interno(cotacao_id,revisao_id,total,itens)
 select p_id,p_rev,q.total,'[{"produto_codigo":"QA1","subgrupo":"2.FIXTURE","linha":2}]'::jsonb from public.compras_cotacao_rascunhos q where q.id=p_id returning id $$;
create function public.fn_gestao_pedido_interno_compromissos(p_inicio date,p_fim date) returns table(valor numeric) language sql as $$
 select total from painel.gestao_pedido_interno $$;
`)
const legacy=readFileSync(new URL("../docs/compras/gestao_pedido_operacional_unificado.sql",import.meta.url),"utf8").split("create function public.fn_gestao_pedidos_operacionais_listar")[0]
await db.exec(legacy)
await db.exec(readFileSync(new URL("../docs/compras/gestao_pedido_decisao_interna.sql",import.meta.url),"utf8"))
const date=(await db.query(`select (now() at time zone 'America/Campo_Grande')::date::text as base,
 (date_trunc('month',now() at time zone 'America/Campo_Grande')+interval '1 month')::date::text as month`)).rows[0]
const order={filial:"CG",itens:[{produto_codigo:"QA1",quantidade:2,custo_unitario:100,desconto_percentual:0,fornecedor:"FORNECEDOR QA"}],observacao:null}
const envelope=(status,reasons=[],request=randomUUID(),user=actor)=>({v:1,user,request,...date,commercial:order,classification:[{produto_codigo:"QA1",subgrupo:"2.FIXTURE"}],issued:Date.now(),decision:{status,reasons,total:200}})
const sign=text=>createHmac("sha256",key).update(text).digest("hex")
const save=async(obj,signature=null)=>{
 const txt=JSON.stringify(obj)
 return (await db.query("select public.fn_gestao_pedido_decisao_interna_registrar($1,$2) as result",[txt,signature??sign(txt)])).rows[0].result
}
await db.exec("set role anon")
await assert.rejects(save(envelope("APROVADO_INTERNO")),/permission denied/)
await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${actor}'`)
await assert.rejects(save(envelope("APROVADO_INTERNO"),"0".repeat(64)),/não autenticada/)
await assert.rejects(save(envelope("APROVADO_INTERNO",[],randomUUID(),stranger)),/Identidade/)
const approved=envelope("APROVADO_INTERNO")
const result=await save(approved)
assert.equal(result.estado,"APROVADO_INTERNO")
assert.ok(result.pedido_id>0)
assert.deepEqual(await save(approved),result)
await assert.rejects(save({...approved,commercial:{...order,observacao:"outro conteúdo"}}),/já usada/)
const second=await save(envelope("APROVADO_INTERNO"))
assert.equal(second.estado,"EM_ANALISE")
assert.equal(second.pedido_id,null)
const rejected=await save(envelope("REPROVADO",["VERBA_INSUFICIENTE"]))
assert.equal(rejected.estado,"REPROVADO")
assert.equal(rejected.pedido_id,null)
const got=(await db.query("select estado,motivos from public.fn_gestao_pedidos_decisao_interna_listar()")).rows
assert.equal(got.length,3)
assert.deepEqual(new Set(got.map(r=>r.estado)),new Set(["APROVADO_INTERNO","EM_ANALISE","REPROVADO"]))
await assert.rejects(db.query("select * from painel.gestao_pedido_decisao_interna"),/permission denied/)
await db.exec("reset role")
const counts=(await db.query(`select (select count(*) from painel.gestao_pedido_interno)::int as pedidos,
 (select count(*) from painel.reserva_teste)::int as reservas,(select count(*) from painel.siscom_teste)::int as siscom`)).rows[0]
assert.deepEqual(counts,{pedidos:1,reservas:0,siscom:0})
console.log("SQL: aprovação, reprovação, análise conservadora, idempotência, integridade e acesso verificados.")
await db.close()
