// Run with OTB_TEST_PG_MODULE pointing to a locally installed embedded-postgres module.
// Only this temporary loopback PostgreSQL is used; no production credentials.
import assert from "node:assert/strict"
import {readFile, mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {randomUUID} from "node:crypto"
import {pathToFileURL} from "node:url"
import {createServer} from "node:net"
if(!process.env.OTB_TEST_PG_MODULE) throw Error("Informe OTB_TEST_PG_MODULE")
const {default:EmbeddedPostgres}=await import(pathToFileURL(process.env.OTB_TEST_PG_MODULE))
const dir=await mkdtemp(join(tmpdir(),"otb-pg-"))
const socket=createServer()
await new Promise(resolve=>socket.listen(0,"127.0.0.1",resolve))
const port=socket.address().port
await new Promise((resolve,reject)=>socket.close(e=>e?reject(e):resolve()))
const pg=new EmbeddedPostgres({databaseDir:join(dir,"db"),user:"postgres",password:randomUUID(),port,persistent:false,postgresFlags:["-c","unix_socket_directories=","-h","127.0.0.1","-c","shared_memory_type=mmap"],onLog:process.env.OTB_TEST_VERBOSE?line=>process.stderr.write(line):()=>{}})
const one="00000000-0000-4000-8000-000000000001", other="00000000-0000-4000-8000-000000000002"
const buyerSql=await readFile("supabase/migrations/20261210201000_comprador_formulario_operacional.sql","utf8")
const buyerSource=buyerSql.slice(buyerSql.indexOf("CREATE OR REPLACE FUNCTION public.compras_comprador_gravar("),buyerSql.indexOf("CREATE OR REPLACE FUNCTION public.erp_restringir_api_funcionario()"))
const shared=await readFile("docs/compras/gestao_pedido_reserva_financeira_atomica.sql","utf8")
const capSql=shared.slice(shared.indexOf("CREATE OR REPLACE FUNCTION painel.gestao_otb_reserva_cabe"),shared.indexOf("CREATE OR REPLACE FUNCTION painel.gestao_otb_validar_limites")).replace("$function$\n\nrevoke","$function$;\n\nrevoke")
let connections=[], running=false
try {
 await pg.initialise();await pg.start().catch(e=>{throw e??new Error("PostgreSQL temporário não iniciou")});running=true
 async function connect(){const c=pg.getPgClient();await c.connect();connections.push(c);return c}
 const c=await connect()
 await c.query(`
 create role authenticated; create role anon;
 create schema auth; create schema erp; create schema painel;
 create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.buyer',true),'')::uuid $$;
 create function erp.comprador_piloto_ativo() returns boolean language sql stable as $$select auth.uid() is not null$$;
 create function erp.master_ativo() returns boolean language sql stable as $$select false$$;
 create function public.compras_minhas_filiais() returns text[] language sql stable as $$
  select case when auth.uid()='${one}' then ARRAY['CG']::text[] else ARRAY['RIO']::text[] end $$;
 create table erp.cadastros_autorizados(usuario_id uuid,nome text,status text,area text);
 insert into erp.cadastros_autorizados values ('${one}','Comprador teste','ativado','compras'),('${other}','Outro comprador','ativado','compras');
 create table painel.alex_pedidos_em_aberto(filial_nf text,fornecedor_codigo integer,fornecedor_nome text);
 insert into painel.alex_pedidos_em_aberto values ('CG',1,'Fornecedor teste'),('RIO',1,'Fornecedor teste');
 create table painel.produtos(produto_cod text,descricao text,marca text,linha int,grupo_subgrupo text);
 insert into painel.produtos values ('A','Produto A','Teste',1,'1.A');
 create table public.compras_cotacao_rascunhos(id bigint generated always as identity primary key,filial text,itens jsonb,total numeric,observacao text,criado_por uuid,tipo_pedido text default 'Mercadoria',criado_em timestamptz default now());
 create table erp.comprador_envios(usuario_id uuid,requisicao uuid,cotacao_id bigint,unique(usuario_id,requisicao));
 create table painel.gestao_pedido_revisoes(id bigint generated always as identity primary key,cotacao_id bigint,estado text,motivo text,registrado_por uuid);
 create table painel.gestao_pedido_interno(id bigint generated always as identity primary key,cotacao_id bigint,revisao_id bigint unique,competencia date,filial text,total numeric,itens jsonb,motivo text,registrado_por uuid);
 create table painel.gestao_pedido_reserva_financeira(id bigint generated always as identity primary key,pedido_interno_id bigint unique,cotacao_id bigint unique,limite_id bigint,competencia date,total numeric,linhas jsonb,parcelas jsonb,dias_pmp numeric,dias_giro numeric,motivo text,aprovado_por uuid);
 create table painel.gestao_pedido_reserva_estorno(reserva_id bigint);
 create table painel.gestao_reserva_baixa(reserva_id bigint,registrado_em timestamptz);
 create table painel.gestao_otb_limite_certificado(id bigint generated always as identity primary key,data_base date,competencia date,linhas jsonb,semanas jsonb,primeira_data date,aprovado_em timestamptz default now());
 create table painel.gestao_otb_homologacao_calculo(limite_id bigint,projecao jsonb,tetos_3m jsonb,saldo_abertura numeric,assinatura_caixa text);
 create table painel.v_sosal_pendencias_caixa(tipo_pendencia text);
 create table painel.v_sosal_extratos_divergencias_pendentes(id int);
 create table painel.gestao_cotacao_pedido_siscom(cotacao_id bigint,pedido text);
 create function painel.gestao_otb_validar_projecao(date,jsonb,jsonb) returns boolean language sql as $$select true$$;
 create function painel.gestao_otb_validar_limites(jsonb,jsonb,date,date,numeric) returns boolean language sql as $$select true$$;
 create function public.fn_gestao_otb_certificado_atual() returns jsonb language sql as $$select null::jsonb$$;
 create function public.compras_comprador_enviar_rascunho(p_id bigint) returns void language plpgsql as $$
 begin
  if not exists(select 1 from public.compras_cotacao_rascunhos q where q.id=p_id and q.criado_por=auth.uid() and q.filial=any(public.compras_minhas_filiais())) then raise exception 'Rascunho não autorizado' using errcode='42501'; end if;
  if not exists(select 1 from painel.gestao_pedido_revisoes where cotacao_id=p_id) then insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(p_id,'EM_REVISAO','Teste',auth.uid()); end if;
 end $$;
 ${buyerSource}
 ${capSql}
 `)
 const migration=await readFile("supabase/migrations/20261214144500_compras_avaliacao_automatica.sql","utf8")
 await c.query(migration)
 await c.query(`
 -- Stub the two upstream datasets; keep payment, revision, reservation, scope and audit logic real.
 create or replace function painel.compras_auto_caixa() returns jsonb language sql stable
 as $$select '{"certificado":true,"registros":[]}'::jsonb$$;
 create or replace function painel.compras_auto_cmv(p_data_base date,p_codigos text[])
 returns table(produto_codigo text,grupo_subgrupo text,cmv_previsto_90d numeric,data_fim date,custo_producao_pendente boolean)
 language sql stable as $$ select 'A'::text,'1.A'::text,900000::numeric,p_data_base,false where 'A'=any(p_codigos) $$;
 grant usage on schema auth to authenticated;
 `)
 const c1=await connect(),c2=await connect(),c3=await connect()
 await c1.query("select set_config('test.buyer',$1,false)",[one])
 await c2.query("select set_config('test.buyer',$1,false)",[one])
 await c3.query("select set_config('test.buyer',$1,false)",[other])
 await Promise.all([c1,c2,c3].map(client=>client.query("set role authenticated")))
 const submit=async(client,cents,req=randomUUID(),terms="30",filial="CG")=> (await client.query(
  "select public.compras_comprador_gravar_avaliar($1,$2,'1','CIF',$3,(now() at time zone 'America/Campo_Grande')::date,$4,null,true) as v",
  [req,filial,terms,JSON.stringify([{codigo:"A",quantidade:1,custo:cents/100}])])).rows[0].v
 const counts=async()=> (await c.query("select count(*)::int as reservas,coalesce(sum(total),0)::int as total from painel.gestao_pedido_reserva_financeira")).rows[0]
 assert.equal((await submit(c1,300000)).motivo,"OTB_INDISPONIVEL")
 assert.deepEqual(await counts(),{reservas:0,total:0})
 await assert.rejects(submit(c3,300000),{code:"42501"})
 await assert.rejects(c1.query("select painel.compras_auto_caixa()"),{code:"42501"})
 await assert.rejects(c1.query("select public.compras_otb_saldo_reservado()"),{code:"42501"})
 await c.query(`
 with d as(select (now() at time zone 'America/Campo_Grande')::date as hoje),
 cap as(insert into painel.gestao_otb_limite_certificado(data_base,competencia,linhas,semanas,primeira_data)
 select hoje,(date_trunc('month',hoje)+interval '1 month')::date,'[{"linha":1,"saldo":10000}]','[]',hoje from d returning id)
 insert into painel.gestao_otb_homologacao_calculo select id,'[]','[{"teto":20000}]',0,md5('[]') from cap;
 `)
 await c.query("update painel.gestao_otb_limite_certificado set semanas=jsonb_build_array(jsonb_build_object('data', data_base+30,'limite',2999))")
 const cashRejected=await submit(c1,300000)
 assert.equal(cashRejected.motivo,"CAIXA_OU_VERBA_INSUFICIENTE")
 assert.deepEqual(await counts(),{reservas:0,total:0})
 await c.query("update painel.gestao_otb_limite_certificado set semanas='[]'")
 const draftReq=randomUUID()
 const draft=(await c1.query("select public.compras_comprador_gravar($1,'CG','1','CIF','A combinar',(now() at time zone 'America/Campo_Grande')::date,$2,null,false) as id",[draftReq,'[{"codigo":"A","quantidade":1,"custo":100}]'])).rows[0].id
 assert.equal((await c.query("select count(*)::int as n from painel.compras_resultado_automatico where cotacao_id=$1",[draft])).rows[0].n,0)
 assert.deepEqual(await counts(),{reservas:0,total:0})
 const badTerms=await submit(c1,300000,randomUUID(),"A combinar")
 assert.equal(badTerms.estado,"EM_ANALISE")
 assert.deepEqual(await counts(),{reservas:0,total:0})
 const retry=randomUUID(), approved=await submit(c1,300000,retry)
 assert.equal(approved.estado,"RESERVA_FINANCEIRA")
 assert.deepEqual(await submit(c1,300000,retry),approved)
 assert.deepEqual(await counts(),{reservas:1,total:3000})
 const rejected=await submit(c2,700001)
 assert.equal(rejected.motivo,"CAIXA_OU_VERBA_INSUFICIENTE")
 assert.equal(rejected.estado,"REPROVADO")
 assert.equal((await c.query("select count(*)::int as n from painel.gestao_pedido_interno")).rows[0].n,1)
 // Hold a real transaction open through the first submission; the other connection must wait and recalculate.
 await c1.query("begin")
 assert.equal((await submit(c1,400000)).estado,"RESERVA_FINANCEIRA")
 let committed=false
 const concurrent=submit(c2,400000).then(v=>{assert.equal(committed,true);return v})
 await new Promise(resolve=>setTimeout(resolve,120))
 committed=true
 await c1.query("commit")
 assert.equal((await concurrent).estado,"REPROVADO")
 assert.deepEqual(await counts(),{reservas:2,total:7000})
 // A SISCOM linkage is an attribution, not another reservation; the remainder is unchanged for this certificate.
 await c.query("insert into painel.gestao_cotacao_pedido_siscom values ($1,'TESTE')",[approved.cotacao_id])
 assert.equal((await submit(c2,300001)).estado,"REPROVADO")
 assert.equal((await submit(c2,300000)).estado,"RESERVA_FINANCEIRA")
 assert.deepEqual(await counts(),{reservas:3,total:10000})
 console.log("PASS: limite ausente, prazo incompleto, outra filial, privacidade, aprovação, rascunho sem desconto, limite de caixa, reenvio, saldo restante, concorrência real e vínculo sem segunda reserva.")
} finally {
 await Promise.allSettled(connections.map(c=>c.end()))
 if(running)await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true})
}
