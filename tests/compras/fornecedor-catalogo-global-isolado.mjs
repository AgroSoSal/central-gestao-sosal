import assert from "node:assert/strict"
import { mkdtemp,readFile,rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { randomUUID } from "node:crypto"
import { createServer } from "node:net"
const {default:EmbeddedPostgres}=await import(pathToFileURL(process.env.SUPPLIER_TEST_PG_MODULE))
const dir=await mkdtemp(join(tmpdir(),"supplier-global-")), socket=createServer()
await new Promise(resolve=>socket.listen(0,"127.0.0.1",resolve))
const port=socket.address().port
await new Promise(resolve=>socket.close(resolve))
const pg=new EmbeddedPostgres({databaseDir:join(dir,"db"),user:"postgres",password:randomUUID(),port,persistent:false,postgresFlags:["-c","unix_socket_directories=","-h","127.0.0.1"],onLog:()=>{}})
const id="00000000-0000-4000-8000-000000000001", filial=["AN","BDS","CG","CX","PG","RIO"]
let c,running=false
try{
 await pg.initialise();await pg.start();running=true;c=pg.getPgClient();await c.connect()
 await c.query(`
 create role anon;create role authenticated;
 create schema auth;create schema erp;create schema painel;
 create function auth.uid() returns uuid language sql as $$select '${id}'::uuid$$;
 create function public.compras_minhas_filiais() returns text[] language sql as $$select string_to_array(current_setting('test.scope',true),',')$$;
 create table public.profiles(id uuid, role text, ativo boolean);
 insert into public.profiles values ('${id}','master',true);
 create table erp.cadastros_autorizados(usuario_id uuid,nome text,status text,area text);
 insert into erp.cadastros_autorizados values ('${id}','Comprador teste','ativado','compras');
 create table painel.alex_pedidos_em_aberto(filial_nf text,fornecedor_codigo integer,fornecedor_nome text);
 insert into painel.alex_pedidos_em_aberto values ('CG',472,'DISTRIBUIDORA LOPES COMERCIO ATACADISTA LTDA'),('CG',472,' distribuidora lopes comercio atacadista ltda '),('CG',999,'EMPRESA A'),('BDS',999,'EMPRESA B');
 create table painel.alex_rpa_pedidos_compra(fornecedor_codigo integer,fornecedor_nome text);
 insert into painel.alex_rpa_pedidos_compra values (777,'FORNECEDOR DO HISTORICO'),(472,'NOME DESATUALIZADO'),(888,'DUPLICADO A'),(888,'DUPLICADO B');
 create table painel.produtos(produto_cod text,descricao text,marca text);
 insert into painel.produtos values ('1','Produto teste','Marca teste');
 create table public.compras_cotacao_rascunhos(id bigint generated always as identity primary key,filial text,itens jsonb,total numeric,observacao text,criado_por uuid,tipo_pedido text default 'Mercadoria');
 create table erp.comprador_envios(usuario_id uuid,requisicao uuid,cotacao_id bigint);
 create table painel.gestao_pedido_revisoes(cotacao_id bigint,estado text,motivo text,registrado_por uuid);
 `)
 if(process.env.SUPPLIER_BASE_SQL) await c.query(await readFile(process.env.SUPPLIER_BASE_SQL,"utf8"))
 else await c.query(await readFile("supabase/migrations/20261214191900_catalogo_fornecedores_rede.sql","utf8"))
 await c.query("select set_config('test.scope','AN,BDS,CG,CX,PG,RIO',false)")
 for(const f of filial){
  const result=await c.query("select public.compras_comprador_opcoes($1) op",[f])
  assert.equal(result.rows[0].op.fornecedores.find(x=>x.codigo==="472")?.nome,"DISTRIBUIDORA LOPES COMERCIO ATACADISTA LTDA",f)
  assert.equal(result.rows[0].op.fornecedores.find(x=>x.codigo==="777")?.nome,"FORNECEDOR DO HISTORICO",f)
  assert.equal(result.rows[0].op.fornecedores.some(x=>x.codigo==="888"),false,f)
  assert.equal((await c.query("select count(*)::int n from public.fn_compras_fornecedores_pedidos_web($1) where codigo='472'",[f])).rows[0].n,1,f)
 }
 assert.equal((await c.query("select nome from public.fn_compras_fornecedores_pedidos_web('BDS') where codigo='999'")).rows[0].nome,"EMPRESA B")
 assert.equal((await c.query("select nome from public.fn_compras_fornecedores_pedidos_web('AN') where codigo='999'")).rowCount,0)
 const req=randomUUID(), items=JSON.stringify([{codigo:"1",quantidade:1,custo:100,desconto:0}])
 const submit=(f,code)=>c.query("select public.compras_comprador_gravar($1,$2,$3,'CIF','30',current_date,$4,null,true)",[req,f,code,items])
 await submit("BDS","472");await submit("BDS","472")
 const saved=(await c.query("select q.filial,q.itens->0->>'fornecedor' fornecedor,r.estado from public.compras_cotacao_rascunhos q join painel.gestao_pedido_revisoes r on r.cotacao_id=q.id")).rows
 assert.deepEqual(saved,[{filial:"BDS",fornecedor:"DISTRIBUIDORA LOPES COMERCIO ATACADISTA LTDA",estado:"EM_REVISAO"}])
 await assert.rejects(submit("AN","999"),{code:"22023"})
 await c.query("select set_config('test.scope','CG',false)")
 await assert.rejects(c.query("select public.compras_comprador_opcoes('BDS')"),{code:"42501"})
 await assert.rejects(submit("BDS","472"),{code:"42501"})
 assert.equal((await c.query("select has_function_privilege('authenticated','painel.compras_catalogo_fornecedores_rede(text)','EXECUTE') p")).rows[0].p,false)
 console.log("PASS: 472 nas seis filiais, lista Master e comprador, gravação na filial original, revisão, reenvio, casos ambíguos e escopo.")
}finally{
 if(c) await c.end().catch(()=>{});if(running) await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true})
}
