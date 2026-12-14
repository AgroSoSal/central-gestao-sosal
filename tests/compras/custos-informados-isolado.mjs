import assert from "node:assert/strict"
import {mkdtemp,readFile,rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"
import {randomUUID} from "node:crypto"
import {createServer} from "node:net"
const {default:EmbeddedPostgres}=await import(pathToFileURL(process.env.COSTS_TEST_PG_MODULE))
const dir=await mkdtemp(join(tmpdir(),"purchase-costs-")), socket=createServer()
await new Promise(resolve=>socket.listen(0,"127.0.0.1",resolve))
const port=socket.address().port
await new Promise(resolve=>socket.close(resolve))
const pg=new EmbeddedPostgres({databaseDir:join(dir,"db"),user:"postgres",password:randomUUID(),port,persistent:false,postgresFlags:["-c","unix_socket_directories=","-h","127.0.0.1"],onLog:()=>{}})
const user="00000000-0000-4000-8000-000000000001"
let c,running=false
try{
 await pg.initialise();await pg.start();running=true;c=pg.getPgClient();await c.connect()
 await c.query(`
 create role anon; create role authenticated;
 create schema painel;create schema erp;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select '${user}'::uuid$$;
 create table public.profiles(id uuid,role text,ativo boolean);
 insert into public.profiles values ('${user}','master',true);
 create function public.compras_minhas_filiais() returns text[] language sql stable as $$select array['CG']::text[]$$;
 create function painel.compras_catalogo_fornecedores_rede(text) returns table(codigo text,nome text)
  language sql as $$select '472'::text,'Fornecedor teste'::text$$;
 create table painel.produtos(produto_cod text,descricao text,marca text);
 insert into painel.produtos values ('1','Produto teste','Marca teste');
 create table erp.cadastros_autorizados(usuario_id uuid,nome text,status text,area text);
 insert into erp.cadastros_autorizados values ('${user}','Comprador teste','ativado','compras');
 create table public.compras_cotacao_rascunhos(id bigint generated always as identity primary key,filial text,itens jsonb,total numeric,observacao text,criado_por uuid);
 create table erp.comprador_envios(usuario_id uuid,requisicao uuid,cotacao_id bigint);
 create table painel.gestao_pedido_revisoes(cotacao_id bigint,estado text,motivo text,registrado_por uuid);
 `)
 await c.query(await readFile("supabase/migrations/20261214193800_custos_informados_pedido_compra.sql","utf8"))
 await c.query(await readFile("supabase/migrations/20261214194100_outros_impostos_pedido_compra.sql","utf8"))
 const values={ipi:250,icms:0,st:750,outros:120,frete:1830}
 const header={custos_informados_centavos:values}
 const forMaster={produto_codigo:"1",quantidade:2,custo_unitario:35,desconto_percentual:0,cabecalho_web:header}
 const forBuyer={codigo:"1",quantidade:2,custo:35,desconto:0,cabecalho_web:header}
 const master=async(items)=>(await c.query("select public.fn_compras_salvar_cotacao_rascunho('CG',$1) id",[JSON.stringify(items)])).rows[0].id
 const buyer=async(items)=>(await c.query("select public.compras_comprador_gravar($1,'CG','472','CIF','30',current_date,$2,null,true) id",[randomUUID(),JSON.stringify(items)])).rows[0].id
 const one=await master([forMaster]),two=await buyer([forBuyer])
 const rows=(await c.query("select total,itens->0->'cabecalho_web'->'custos_informados_centavos' custos from public.compras_cotacao_rascunhos where id in($1,$2) order by id",[one,two])).rows
 assert.deepEqual(rows.map(r=>({total:Number(r.total),custos:r.custos})),[{total:70,custos:values},{total:70,custos:values}])
 assert.equal((await c.query("select estado from painel.gestao_pedido_revisoes where cotacao_id=$1",[two])).rows[0].estado,"EM_REVISAO")
 const {cabecalho_web:unused,...legado}=forMaster
 assert.ok(await master([legado]))
 for(const costs of [{frete:-1},{outros:-1},{ipi:"50"},{icms:0.4},{st:100000000000},{extra:0},[],null]){
  const invalid={custos_informados_centavos:costs}
  await assert.rejects(master([{...forMaster,cabecalho_web:invalid}]),{code:"22023"})
  await assert.rejects(buyer([{...forBuyer,cabecalho_web:invalid}]),{code:"22023"})
 }
 await assert.rejects(master([forMaster,forMaster]),{code:"22023"})
 assert.equal((await c.query("select has_function_privilege('authenticated','painel.compras_custos_informados_validos(jsonb)','EXECUTE') aberto")).rows[0].aberto,false)
 console.log("PASS: comprador e Master preservam IPI, ICMS, ST e frete sem alterar total; revisão, legado e valores inválidos conferidos.")
}finally{if(c)await c.end().catch(()=>{});if(running)await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true})}
