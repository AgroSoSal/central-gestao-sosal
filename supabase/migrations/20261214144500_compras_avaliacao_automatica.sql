-- Automatic buyer order decision. Reference values remain private; buyer receives only outcome.
-- The core routines below use the same rules and global lock as financial approval.
-- Only the two buyer endpoints may reach them, after checking buyer status and order ownership.

CREATE OR REPLACE FUNCTION painel.compras_auto_caixa()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; j jsonb;
begin
 with fonte as (
 select r.referencia_tecnica conta_ref,r.numero_conta,r.data_ultimo_saldo,r.saldo_informado_siscom,
 f.id importacao_id, f.arquivo_sha256, f.saldo_final, f.data_fim,
 a.id ateste_id,a.saldo_banco,a.evidencia,a.registrado_em,
 coalesce(a.data_saldo_siscom=r.data_ultimo_saldo and a.saldo_siscom=r.saldo_informado_siscom and a.importacao_id=f.id and a.arquivo_hash=f.arquivo_sha256 and a.saldo_banco=r.saldo_informado_siscom and f.saldo_final=r.saldo_informado_siscom,false) coincide,
 exists(select 1 from painel.sosal_extratos_auditoria_interna au where au.importacao_id=f.id and au.arquivo_sha256=f.arquivo_sha256 and au.resultado='CONFERE') auditado
 from painel.v_sosal_recencia_extratos r
 left join lateral(select id,arquivo_sha256,saldo_final,data_fim from painel.alex_extratos_importacoes where conta_ref=r.referencia_tecnica order by registrado_em desc,id desc limit 1) f on true
 left join lateral(
   -- Reaproveita evidência externa de mesma data/saldo, sem duplicar o registro
   -- ou declarar que uma conferência antiga ocorreu hoje. A evidência mais
   -- recente prevalece, inclusive se apontar divergência.
   select e.* from (
    select x.id,x.data_saldo_siscom,x.saldo_siscom,x.saldo_banco,x.importacao_id,x.arquivo_hash,x.evidencia,x.registrado_em
    from painel.gestao_caixa_ateste_atual x
    where x.conta_ref=r.referencia_tecnica and x.data_base=d
    union all
    select h.id,h.data_saldo,h.saldo_siscom,h.saldo_banco,f.id,f.arquivo_sha256,
       'Conferência bancária existente #'||h.id::text||': '||h.evidencia,h.registrado_em
    from painel.gestao_conferencia_bancaria h
    where h.conta_ref=r.referencia_tecnica and h.data_saldo=d and r.data_ultimo_saldo=d
   ) e order by e.registrado_em desc,e.id desc limit 1
 ) a on true
 )
 select jsonb_build_object('data_base',d,'contas',count(*),'confirmadas',count(*) filter(where coincide),'auditadas',count(*) filter(where auditado),'certificado',count(*)>0 and bool_and(coincide and auditado),'gerencial_disponivel',count(*)>0 and coalesce(bool_and(coalesce(auditado and saldo_informado_siscom is not null and saldo_final is not null and data_fim=data_ultimo_saldo and data_ultimo_saldo<=d,false)),false),'saldo_gerencial',case when count(*)>0 and bool_and(coalesce(auditado and saldo_informado_siscom is not null and saldo_final is not null and data_fim=data_ultimo_saldo and data_ultimo_saldo<=d,false)) then sum(least(saldo_informado_siscom,saldo_final)) else null end,'divergencias_arquivo',count(*) filter(where abs(saldo_informado_siscom-saldo_final)>0.01),'data_gerencial_mais_antiga',min(data_ultimo_saldo),'saldo_confirmado',case when count(*)>0 and bool_and(coincide and auditado) then sum(saldo_informado_siscom) else null end,'registros',coalesce(jsonb_agg(jsonb_build_object('conta_ref',conta_ref,'numero_conta',numero_conta,'data_ultimo_saldo',data_ultimo_saldo,'saldo_siscom',saldo_informado_siscom,'saldo_banco',saldo_banco,'evidencia',evidencia,'registrado_em',registrado_em,'confere',coincide,'auditado',auditado) order by numero_conta),'[]'::jsonb)) into j from fonte;
 return j;
end $function$;
revoke all on function painel.compras_auto_caixa() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION painel.compras_auto_certificado()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; a jsonb; j jsonb;
begin
 a:=painel.compras_auto_caixa();
 select jsonb_build_object('id',l.id,'data_base',l.data_base,'competencia',l.competencia,'linhas',l.linhas,'semanas',l.semanas,'projecao',h.projecao,'tetos_3m',h.tetos_3m,'aprovado_em',l.aprovado_em,'saldo_abertura',h.saldo_abertura,'vigente',coalesce(a->>'certificado'='true' and h.assinatura_caixa=md5((a->'registros')::text) and not exists(select 1 from painel.v_sosal_pendencias_caixa where tipo_pendencia not in ('CARGA_ANTIGA','CONCILIACAO_BANCARIA_PENDENTE')) and not exists(select 1 from painel.v_sosal_extratos_divergencias_pendentes),false)) into j from painel.gestao_otb_limite_certificado l join painel.gestao_otb_homologacao_calculo h on h.limite_id=l.id where l.data_base=d;
 return j;
end $function$;
revoke all on function painel.compras_auto_certificado() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION painel.compras_auto_cmv(p_data_base date, p_codigos text[])
 RETURNS TABLE(produto_codigo text, grupo_subgrupo text, cmv_previsto_90d numeric, data_fim date, custo_producao_pendente boolean)
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
begin
  if p_data_base is null or p_data_base < date '2022-01-01'
    or p_data_base > current_date+interval '30 days' then
    raise exception 'Data-base inválida' using errcode='22023';
  end if;

  if p_codigos is null or cardinality(p_codigos) not between 1 and 40 or exists(select 1 from unnest(p_codigos) c where c is null or length(c)>60) then raise exception 'Seleção inválida' using errcode='22023'; end if;
  return query
  with custo_proprio as (
    select c.dimensao as produto_cod, c.valor as custo_extra_unidade
    from public.compras_dashboard_config_237 c
    where c.grupo = 'producao_referencia'
      and c.codigo = 'producao_custo_extra_un_' || c.dimensao
      and c.competencia is null
      and c.versao = '2.3.7'
      and c.situacao in ('referencia','homologado')
      and c.origem_aba = 'Produção Própria'
      and c.valor >= 0
  ), fonte as (
    select a.produto_cod, a.grupo_subgrupo, a.loja,a.qtde_90d,a.venda_90d,
      a.custo_90d,a.qtde_base_aa,a.qtde_prox_aa,a.venda_prox_aa,
      a.custo_prox_aa,a.data_fim
    from painel.mv_abc_janelas a
    where left(a.grupo_subgrupo,2) in ('1.','2.','3.','4.')
      and a.data_fim <= p_data_base
  ), por_sku as (
    select f.produto_cod,f.grupo_subgrupo,
      sum(f.qtde_90d) as d,
      sum(f.venda_90d) as e,
      sum(f.custo_90d) as custo,
      sum(f.qtde_prox_aa) filter (where f.loja<>'Anastácio') as h,
      sum(f.qtde_90d) filter (where f.loja='Anastácio') as i,
      sum(f.venda_prox_aa) as vda_prox,
      sum(f.custo_prox_aa) as custo_prox,
      sum(f.qtde_prox_aa) as qtd_prox,
      sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_90,
      sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')) as comp_base,
      max(f.data_fim) as fim
    from fonte f group by f.produto_cod,f.grupo_subgrupo
  ), por_subgrupo as (
    select f.grupo_subgrupo,
      sum(f.qtde_90d) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde'))
      /nullif(sum(f.qtde_base_aa) filter (where f.loja in ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde')),0) as crescimento
    from fonte f group by f.grupo_subgrupo
  ), entradas as (
    select s.*,coalesce(c.custo_extra_unidade,0) as custo_extra,
      case when p.descricao ilike '%SO SAL%' and s.grupo_subgrupo like '1.%'
        and c.produto_cod is null then 1 else 0 end as sem_custo_proprio,
      greatest(0,least(4,coalesce(s.comp_90/nullif(s.comp_base,0),g.crescimento,1))) as m
    from por_sku s
    left join por_subgrupo g using (grupo_subgrupo)
    left join custo_proprio c on c.produto_cod=s.produto_cod
    left join painel.produtos p on p.produto_cod=s.produto_cod
  ), projecao as (
    select x.produto_cod,x.grupo_subgrupo,x.fim,x.sem_custo_proprio,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0)) as qty_prev,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0))*
        (case when x.d>0 then x.e/x.d else coalesce(x.vda_prox/nullif(x.qtd_prox,0),0) end) as vendas,
      (x.m*coalesce(x.h,0)+coalesce(x.i,0))*
        (case when x.d>0 then (x.e-x.custo-x.d*x.custo_extra)/x.d
          else coalesce((x.vda_prox-x.custo_prox)/nullif(x.qtd_prox,0),0)-x.custo_extra end) as margem
    from entradas x
  )
  select p.produto_cod::text,p.grupo_subgrupo::text,(p.vendas-p.margem)::numeric,p.fim::date,(p.sem_custo_proprio>0)
  from projecao p where p.produto_cod::text=any(p_codigos)
  order by p.produto_cod,p.grupo_subgrupo;
end;
$function$;
revoke all on function painel.compras_auto_cmv(date,text[]) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION painel.compras_auto_revisar(p_id bigint, p_esperado bigint, p_acao text, p_motivo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '5s'
 SET lock_timeout TO '2s'
AS $function$
declare q public.compras_cotacao_rascunhos%rowtype; v_id bigint; v_estado text; v_novo text;
begin
 if p_id is null or p_esperado is null or p_esperado<0 or p_motivo is null or length(trim(p_motivo)) not between 5 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 select * into q from public.compras_cotacao_rascunhos r where r.id=p_id and coalesce(r.tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação não encontrada' using errcode='22023'; end if;
 select a.id,a.estado into v_id,v_estado from painel.gestao_pedido_revisoes a where a.cotacao_id=p_id order by a.id desc limit 1;
 if coalesce(v_id,0)<>p_esperado then raise exception 'Versão desatualizada; recarregue' using errcode='40001'; end if;
 v_estado:=coalesce(v_estado,'RASCUNHO');
 v_novo:=case
  when p_acao='ENVIAR' and v_estado in ('RASCUNHO','DEVOLVIDO') then 'EM_REVISAO'
  when p_acao='VALIDAR' and v_estado='EM_REVISAO' then 'AGUARDANDO_VERBA'
  when p_acao='DEVOLVER' and v_estado in ('EM_REVISAO','AGUARDANDO_VERBA') then 'DEVOLVIDO'
  when p_acao='CANCELAR' and v_estado in ('RASCUNHO','EM_REVISAO','DEVOLVIDO','AGUARDANDO_VERBA') then 'CANCELADO'
 end;
 if v_novo is null then raise exception 'Transição inválida; nenhuma autorização criada' using errcode='22023'; end if;
 if v_novo='AGUARDANDO_VERBA' then
  if q.total is null or q.total<=0 or jsonb_typeof(q.itens)<>'array' or jsonb_array_length(q.itens) not between 1 and 40 or exists(
   select 1 from jsonb_array_elements(q.itens) i where
   nullif(trim(i->>'fornecedor'),'') is null or lower(trim(i->>'fornecedor'))='fornecedor a confirmar' or
   nullif(trim(i->>'condicao_pagamento'),'') is null or nullif(trim(i->>'chegada_prevista'),'') is null or
   nullif(trim(i->>'comprador'),'') is null or nullif(trim(i->>'frete'),'') is null or lower(trim(i->>'frete')) not in ('cif','fob')
  ) or (select count(distinct lower(trim(i->>'fornecedor'))) from jsonb_array_elements(q.itens) i)<>1 then raise exception 'Conferir fornecedor único, comprador, frete, chegada e pagamento' using errcode='22023'; end if;
 end if;
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(p_id,v_novo,trim(p_motivo),(select auth.uid())) returning id into v_id;
 return v_id;
end $function$;
revoke all on function painel.compras_auto_revisar(bigint,bigint,text,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION painel.compras_auto_gravar_interno(p_id bigint, p_revisao bigint, p_motivo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '8s'
 SET lock_timeout TO '2s'
AS $function$
declare q public.compras_cotacao_rascunhos%rowtype; rev painel.gestao_pedido_revisoes%rowtype; v_id bigint; v_itens jsonb; v_total numeric;
begin
 if p_id is null or p_revisao is null or p_motivo is null or length(trim(p_motivo)) not between 5 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 select * into q from public.compras_cotacao_rascunhos where id=p_id and coalesce(tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação inexistente' using errcode='22023'; end if;
 select * into rev from painel.gestao_pedido_revisoes where cotacao_id=p_id order by id desc limit 1;
 if rev.id is distinct from p_revisao or rev.estado is distinct from 'AGUARDANDO_VERBA' then raise exception 'Revisão comercial vigente obrigatória' using errcode='22023'; end if;
 if exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id) then raise exception 'Pedido já vinculado ao SISCOM' using errcode='22023'; end if;
 select i.id into v_id from painel.gestao_pedido_interno i where i.revisao_id=p_revisao;
 if found then return v_id; end if;
 if q.total<=0 or q.total is null or jsonb_typeof(q.itens)<>'array' or jsonb_array_length(q.itens) not between 1 and 40 then raise exception 'Itens inválidos' using errcode='22023'; end if;
 -- Classificação e valor derivados da fonte, não do navegador.
 with itens as (select x.* from jsonb_to_recordset(q.itens) x(produto_codigo text,quantidade numeric,custo_unitario numeric,desconto_percentual numeric)),
 clas as (select i.*,p.linha,p.grupo_subgrupo,p.n from itens i left join lateral (select min(linha) linha,min(grupo_subgrupo) grupo_subgrupo,count(distinct (linha,grupo_subgrupo)) n from painel.produtos where produto_cod=i.produto_codigo) p on true)
 select jsonb_agg(jsonb_build_object('produto_codigo',produto_codigo,'linha',linha,'subgrupo',grupo_subgrupo,'valor',round(quantidade*custo_unitario*(1-desconto_percentual/100),2))),sum(round(quantidade*custo_unitario*(1-desconto_percentual/100),2))
 into v_itens,v_total from clas where n=1 and linha between 1 and 4 and grupo_subgrupo is not null and btrim(grupo_subgrupo)<>'' and quantidade>0 and custo_unitario>=0 and desconto_percentual between 0 and 100;
 if v_itens is null or jsonb_array_length(v_itens)<>jsonb_array_length(q.itens) or v_total is distinct from q.total then raise exception 'Classificação ou valores dos produtos divergentes' using errcode='22023'; end if;
 insert into painel.gestao_pedido_interno(cotacao_id,revisao_id,competencia,filial,total,itens,motivo,registrado_por)
 values(p_id,p_revisao,(date_trunc('month',now() at time zone 'America/Campo_Grande')+interval '1 month')::date,q.filial,v_total,v_itens,trim(p_motivo),(select auth.uid())) returning id into v_id;
 return v_id;
end $function$;
revoke all on function painel.compras_auto_gravar_interno(bigint,bigint,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION painel.compras_auto_reservar(p_id bigint, p_motivo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '15s'
 SET lock_timeout TO '3s'
AS $function$
declare d date:=(now() at time zone 'America/Campo_Grande')::date; q public.compras_cotacao_rascunhos%rowtype; i painel.gestao_pedido_interno%rowtype; l painel.gestao_otb_limite_certificado%rowtype; r bigint; h jsonb; v_teto numeric; v_aprovado timestamptz; v_count int; v_linhas jsonb; v_uso jsonb; v_parcelas jsonb; v_todas jsonb; v_cmv numeric; v_match int; v_pmp numeric; v_giro numeric; v_dias int[]; v_terms text; v_chegada date; n int; c bigint; v_revisao bigint;
begin
 if p_id is null or p_motivo is null or length(trim(p_motivo)) not between 5 and 500 then raise exception 'Dados inválidos' using errcode='22023'; end if;
 -- Serializa aprovações globais, inclusive em diferentes linhas e filiais.
 perform pg_advisory_xact_lock(74231002);
 select * into q from public.compras_cotacao_rascunhos where id=p_id and coalesce(tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação inexistente' using errcode='22023'; end if;
 select id into r from painel.gestao_pedido_reserva_financeira where cotacao_id=p_id;
 if found then if exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r) then raise exception 'Reserva estornada; crie outra cotação' using errcode='22023'; end if; return r; end if;
 select id into v_revisao from painel.gestao_pedido_revisoes where cotacao_id=p_id and estado='AGUARDANDO_VERBA' and id=(select max(id) from painel.gestao_pedido_revisoes where cotacao_id=p_id);
 select * into i from painel.gestao_pedido_interno where cotacao_id=p_id and revisao_id=v_revisao;
 if not found or exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id) then raise exception 'Pedido interno vigente e ainda não emitido obrigatório' using errcode='22023'; end if;
 h:=painel.compras_auto_certificado();
 if h is null or h->>'vigente' is distinct from 'true' then raise exception 'Caixa atual ou homologação da OTB indisponível' using errcode='P0001'; end if;
 select * into l from painel.gestao_otb_limite_certificado where id=(h->>'id')::bigint;
 if not found or l.competencia is distinct from i.competencia then raise exception 'Limite vigente de outra competência' using errcode='P0001'; end if;
 v_teto:=(h->'tetos_3m'->0->>'teto')::numeric;
 if not painel.gestao_otb_validar_projecao(d,h->'projecao',h->'tetos_3m') or not painel.gestao_otb_validar_limites(l.linhas,l.semanas,d,l.primeira_data,v_teto) then raise exception 'Homologação inconsistente' using errcode='P0001'; end if;
 if (select sum(x.saldo) from jsonb_to_recordset(l.linhas) x(saldo numeric))>floor(v_teto*85)/100 then
  raise exception 'Limite vigente diverge da política de 85%% do comprador' using errcode='P0001';
 end if;
 -- A linked reservation from an older base may already be included in the SISCOM opening.
 -- Do not treat that ambiguous amount as new spend, or as free money.
 if exists(select 1 from painel.gestao_pedido_reserva_financeira a
   join painel.gestao_cotacao_pedido_siscom s on s.cotacao_id=a.cotacao_id
   where a.competencia=i.competencia and a.limite_id<>l.id
   and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id)) then
  raise exception 'Conciliação necessária para reserva já vinculada em outra base de OTB' using errcode='P0001';
 end if;
 -- K26 + revalidação do cadastro atual; nenhum valor da interface é utilizado.
 if i.total is distinct from q.total or exists(select 1 from jsonb_to_recordset(i.itens) x(produto_codigo text,linha int,subgrupo text,valor numeric) where x.produto_codigo is null or x.valor is null or x.valor<0 or not exists(select 1 from painel.produtos p where p.produto_cod=x.produto_codigo and p.linha=x.linha and p.grupo_subgrupo=x.subgrupo)) then raise exception 'Cadastro ou valor divergente' using errcode='22023'; end if;
 -- K22: CMV futuro por SKU, não CMV histórico, sem custo de produção pendente.
 with itens as (select distinct produto_codigo,subgrupo from jsonb_to_recordset(i.itens) x(produto_codigo text,subgrupo text)), cmv as (select * from painel.compras_auto_cmv(d,array(select produto_codigo from itens))) select count(*),sum(c.cmv_previsto_90d)/90 into v_match,v_cmv from itens a join cmv c on c.produto_codigo=a.produto_codigo and c.grupo_subgrupo=a.subgrupo where c.custo_producao_pendente=false and c.cmv_previsto_90d>=0;
 if v_match<>(select count(*) from (select distinct produto_codigo,subgrupo from jsonb_to_recordset(i.itens) x(produto_codigo text,subgrupo text)) t) or v_cmv is null or v_cmv<=0 then raise exception 'K22: CMV previsto incompleto' using errcode='22023'; end if;
 -- Condições de pagamento iguais em todos os itens; aceitar forma canônica
 -- em dias, ent, e 10x. Não inferir prazo quando o dado estiver ausente.
 select min(trim(x->>'condicao_pagamento')),min((x->>'chegada_prevista')::date) into v_terms,v_chegada from jsonb_array_elements(q.itens) x;
 if v_chegada is null or v_chegada<d or (select count(distinct trim(x->>'condicao_pagamento')) from jsonb_array_elements(q.itens) x)<>1 or (select count(distinct x->>'chegada_prevista') from jsonb_array_elements(q.itens) x)<>1 or exists(select 1 from jsonb_array_elements(q.itens) x where nullif(trim(x->>'condicao_pagamento'),'') is null or nullif(trim(x->>'chegada_prevista'),'') is null) then raise exception 'Conferir condição e data de entrega' using errcode='22023'; end if;
 if lower(v_terms)~'^10[[:space:]]*x$' then v_dias:=array[30,60,90,120,150,180,210,240,270,300];
 elsif lower(v_terms)~'^(ent|[0-9]{1,4})([[:space:]]*[/,;-][[:space:]]*(ent|[0-9]{1,4})){0,9}$' then select array_agg(case when trim(t)='ent' then 0 else trim(t)::int end order by ord) into v_dias from regexp_split_to_table(lower(v_terms),'[/,;-]') with ordinality x(t,ord);
 else raise exception 'Condição inválida: informe prazos em dias, ex. 30/60' using errcode='22023'; end if;
 n:=cardinality(v_dias); c:=round(i.total*100)::bigint; v_giro:=i.total/v_cmv; select avg(x) into v_pmp from unnest(v_dias) x;
 if v_pmp<v_giro then raise exception 'K22: PMP inferior ao giro' using errcode='22023'; end if;
 select jsonb_agg(jsonb_build_object('data',v_chegada+t,'valor',((c/n)+case when ord<=c%n then 1 else 0 end)::numeric/100) order by ord) into v_parcelas from unnest(v_dias) with ordinality x(t,ord);
 if exists(select 1 from jsonb_to_recordset(v_parcelas) p(data date,valor numeric) where p.data<l.primeira_data) then raise exception 'K23: vencimento antes da data liberada' using errcode='22023'; end if;
 if exists(select 1 from jsonb_to_recordset(v_parcelas) p(data date,valor numeric) where p.data>d+181) then raise exception 'K24: vencimento fora do horizonte de caixa' using errcode='22023'; end if;
 select jsonb_agg(jsonb_build_object('linha',linha,'valor',valor)) into v_linhas from (select linha,sum(valor) valor from jsonb_to_recordset(i.itens) x(linha int,valor numeric) group by linha) t;
 select coalesce(jsonb_agg(x),'[]'::jsonb) into v_uso from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.linhas) x where a.competencia=i.competencia and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id);
 select coalesce(jsonb_agg(x),'[]'::jsonb)||v_parcelas into v_todas from painel.gestao_pedido_reserva_financeira a cross join lateral jsonb_array_elements(a.parcelas) x where not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id) and not exists(select 1 from painel.gestao_reserva_baixa b where b.reserva_id=a.id and (b.registrado_em at time zone 'America/Campo_Grande')::date<d);
 if not painel.gestao_otb_reserva_cabe(l.linhas,v_uso,v_linhas,l.semanas,v_todas,d) then raise exception 'K24/K25: saldo insuficiente no caixa ou na verba por linha' using errcode='22023'; end if;
 insert into painel.gestao_pedido_reserva_financeira(pedido_interno_id,cotacao_id,limite_id,competencia,total,linhas,parcelas,dias_pmp,dias_giro,motivo,aprovado_por) values(i.id,q.id,l.id,i.competencia,i.total,v_linhas,v_parcelas,v_pmp,v_giro,trim(p_motivo),(select auth.uid())) returning id into r;
 return r;
end $function$;
revoke all on function painel.compras_auto_reservar(bigint,text) from public, anon, authenticated;


create table painel.compras_resultado_automatico (
 cotacao_id bigint primary key references public.compras_cotacao_rascunhos(id),
 comprador_id uuid not null,
 revisao_id bigint not null references painel.gestao_pedido_revisoes(id),
 estado text not null check (estado in ('RESERVA_FINANCEIRA','REPROVADO','EM_ANALISE')),
 motivo text check (motivo in ('OTB_INDISPONIVEL','DADOS_INCOMPLETOS','CAIXA_OU_VERBA_INSUFICIENTE','PRAZO_MENOR_QUE_GIRO','VENCIMENTO_NAO_LIBERADO')),
 pedido_id bigint references painel.gestao_pedido_interno(id),
 reserva_id bigint unique references painel.gestao_pedido_reserva_financeira(id),
 registrado_em timestamptz not null default now(),
 check ((estado='RESERVA_FINANCEIRA' and pedido_id is not null and reserva_id is not null and motivo is null) or
 (estado<>'RESERVA_FINANCEIRA' and pedido_id is null and reserva_id is null and motivo is not null))
);
alter table painel.compras_resultado_automatico enable row level security;
revoke all on painel.compras_resultado_automatico from public, anon, authenticated;

create function painel.compras_auto_avaliar(p_id bigint) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 u uuid:=(select auth.uid());
 d date:=(now() at time zone 'America/Campo_Grande')::date;
 q public.compras_cotacao_rascunhos%rowtype;
 rev painel.gestao_pedido_revisoes%rowtype;
 anterior painel.compras_resultado_automatico%rowtype;
 estado text:='EM_ANALISE'; motivo text; p bigint; r bigint; ri bigint; mensagem text; categoria text;
begin
 if u is null or erp.comprador_piloto_ativo() is not true then
  raise exception 'Comprador ativo obrigatório' using errcode='42501';
 end if;
 -- Same lock as manual finance and reversal. It is acquired before locking a quotation.
 perform pg_advisory_xact_lock(74231002);
 select c.* into q from public.compras_cotacao_rascunhos c
 where c.id=p_id and c.criado_por=u and c.tipo_pedido='Mercadoria'
 and c.filial=any(public.compras_minhas_filiais())
 and exists(select 1 from erp.comprador_envios e where e.cotacao_id=c.id and e.usuario_id=u)
 for update;
 if not found then raise exception 'Pedido não autorizado' using errcode='42501'; end if;
 select * into rev from painel.gestao_pedido_revisoes where cotacao_id=p_id order by id desc limit 1;
 select * into anterior from painel.compras_resultado_automatico where cotacao_id=p_id;
 if found then
  if anterior.revisao_id=rev.id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=anterior.reserva_id) then
   return jsonb_build_object('cotacao_id',p_id,'estado',anterior.estado,'motivo',anterior.motivo,'pedido_id',anterior.pedido_id,'reserva_id',anterior.reserva_id);
  end if;
  return jsonb_build_object('cotacao_id',p_id,'estado','EM_ANALISE','motivo','DADOS_INCOMPLETOS','pedido_id',null,'reserva_id',null);
 end if;
 if rev.estado is distinct from 'EM_REVISAO' or exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=p_id) then
  return jsonb_build_object('cotacao_id',p_id,'estado','EM_ANALISE','motivo','DADOS_INCOMPLETOS','pedido_id',null,'reserva_id',null);
 end if;
 ri:=rev.id;
 if not exists(select 1 from painel.gestao_otb_limite_certificado l where l.data_base=d) then
  motivo:='OTB_INDISPONIVEL';
 else
  begin
   -- Each rejected calculation rolls this block back: no internally approved order survives without its reservation.
   ri:=painel.compras_auto_revisar(p_id,rev.id,'VALIDAR','Validação comercial na avaliação automática do comprador');
   p:=painel.compras_auto_gravar_interno(p_id,ri,'Pedido interno para reserva automática');
   r:=painel.compras_auto_reservar(p_id,'Reserva automática após validação das regras do OTB');
   if r is null then raise exception 'Reserva não criada'; end if;
   estado:='RESERVA_FINANCEIRA';
  exception when sqlstate 'P0001' or sqlstate '22023' or data_exception or lock_not_available then
   get stacked diagnostics mensagem=message_text,categoria=returned_sqlstate;
   ri:=rev.id; p:=null; r:=null; estado:='EM_ANALISE';
   if mensagem='K24/K25: saldo insuficiente no caixa ou na verba por linha' then
    estado:='REPROVADO'; motivo:='CAIXA_OU_VERBA_INSUFICIENTE';
   elsif mensagem='K22: PMP inferior ao giro' then
    estado:='REPROVADO'; motivo:='PRAZO_MENOR_QUE_GIRO';
   elsif mensagem='K23: vencimento antes da data liberada' then
    estado:='REPROVADO'; motivo:='VENCIMENTO_NAO_LIBERADO';
   elsif categoria='P0001' then motivo:='OTB_INDISPONIVEL';
   else motivo:='DADOS_INCOMPLETOS';
   end if;
  end;
  if estado='REPROVADO' then
   ri:=painel.compras_auto_revisar(p_id,rev.id,'DEVOLVER',
    case when motivo='PRAZO_MENOR_QUE_GIRO' then 'Reprovado automaticamente: prazo de pagamento inferior ao giro'
         when motivo='VENCIMENTO_NAO_LIBERADO' then 'Reprovado automaticamente: vencimento antes da data liberada'
         else 'Reprovado automaticamente: saldo insuficiente de verba ou caixa' end);
  end if;
 end if;
 insert into painel.compras_resultado_automatico(cotacao_id,comprador_id,revisao_id,estado,motivo,pedido_id,reserva_id)
 values(p_id,u,ri,estado,motivo,p,r);
 return jsonb_build_object('cotacao_id',p_id,'estado',estado,'motivo',motivo,'pedido_id',p,'reserva_id',r);
end $$;
revoke all on function painel.compras_auto_avaliar(bigint) from public,anon,authenticated;

create function public.compras_comprador_gravar_avaliar(p_requisicao uuid,p_filial text,p_fornecedor text,p_frete text,p_condicao text,p_entrega date,p_itens jsonb,p_observacao text,p_enviar boolean)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='20s' as $$
declare q bigint;
begin
 if p_enviar is distinct from true or erp.comprador_piloto_ativo() is not true then raise exception 'Envio não autorizado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(74231002);
 q:=public.compras_comprador_gravar(p_requisicao,p_filial,p_fornecedor,p_frete,p_condicao,p_entrega,p_itens,p_observacao,true);
 return painel.compras_auto_avaliar(q);
end $$;
revoke all on function public.compras_comprador_gravar_avaliar(uuid,text,text,text,text,date,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.compras_comprador_gravar_avaliar(uuid,text,text,text,text,date,jsonb,text,boolean) to authenticated;

create function public.compras_comprador_enviar_avaliar(p_id bigint)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='20s' as $$
begin
 if erp.comprador_piloto_ativo() is not true then raise exception 'Envio não autorizado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(74231002);
 perform public.compras_comprador_enviar_rascunho(p_id);
 return painel.compras_auto_avaliar(p_id);
end $$;
revoke all on function public.compras_comprador_enviar_avaliar(bigint) from public,anon,authenticated;
grant execute on function public.compras_comprador_enviar_avaliar(bigint) to authenticated;

CREATE OR REPLACE FUNCTION public.erp_restringir_api_funcionario()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare caminho text:=current_setting('request.path',true); papel text:=current_setting('role',true); h jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
begin
 if papel is distinct from 'authenticated' then return; end if;
 -- Conta de Compras tem acesso às operações nominadas após ativação e atribuição de filial.
 -- O vínculo persiste após revogação e não depende de metadados editáveis.
 if exists (select 1 from erp.cadastros_autorizados c
             where c.usuario_id=(select auth.uid()) and c.area='compras') then
   if coalesce(h->>'accept-profile','public')='public' and coalesce(h->>'content-profile','public')='public' then
     if caminho=any(array['/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/compras_concluir_primeiro_login']) then return; end if;
     if caminho=any(array[
       '/rpc/compras_comprador_catalogo',
       '/rpc/compras_comprador_historico',
       '/rpc/compras_comprador_rascunhos',
       '/rpc/compras_comprador_rascunho',
       '/rpc/compras_minhas_filiais',
       '/rpc/compras_reposicao_operacional',
       '/rpc/compras_comprador_opcoes',
       '/rpc/compras_comprador_carteira',
       '/rpc/compras_comprador_meus_pedidos',
       '/rpc/compras_comprador_rupturas',
       '/rpc/compras_comprador_gravar',
       '/rpc/compras_comprador_enviar_rascunho',
       '/rpc/compras_comprador_gravar_avaliar',
       '/rpc/compras_comprador_enviar_avaliar',
       '/rpc/compras_comprador_previsao',
       '/rpc/compras_pedidos_operacionais',
       '/rpc/compras_entregas_operacionais'
     ]) and erp.comprador_piloto_ativo() is true and cardinality(public.compras_minhas_filiais())>0 then return; end if;
   end if;
   raise exception 'Operação fora do perfil de Compras' using errcode='42501';
 end if;
 if erp.master_ativo() then return; end if;
 if coalesce(h->>'accept-profile','public')<>'public' or coalesce(h->>'content-profile','public')<>'public' then raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501'; end if;
 if auth.uid() is not null and caminho=any(array[
 '/rpc/erp_acesso_estado','/rpc/erp_cadastro_ativar','/rpc/erp_remuneracao_catalogo','/rpc/erp_remuneracao_previa','/rpc/erp_remuneracao_analise','/rpc/erp_remuneracao_fechamentos','/rpc/erp_remuneracao_rotativo','/rpc/erp_remuneracao_operacao','/rpc/erp_remuneracao_resumo','/rpc/erp_remuneracao_configuracao','/rpc/erp_remuneracao_salvar_meta','/rpc/erp_remuneracao_salvar_dde','/rpc/erp_remuneracao_salvar_item','/rpc/erp_remuneracao_salvar_regua'
 ]) then return; end if;
 raise exception 'Acesso restrito ao portal do funcionário' using errcode='42501';
end $function$;
CREATE OR REPLACE FUNCTION public.compras_pedidos_operacionais()
 RETURNS TABLE(id bigint, cotacao_id bigint, filial text, total numeric, fornecedor text, itens integer, estado text, pedido_siscom text, registrado_em timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(i.id,q.id),q.id,q.filial,q.total,q.itens->0->>'fornecedor',jsonb_array_length(q.itens),case when l.pedido is not null then 'VINCULADO_SISCOM' when exists(select 1 from painel.gestao_pedido_reserva_financeira f where f.cotacao_id=q.id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=f.id)) then 'RESERVA_FINANCEIRA' when a.estado='REPROVADO' and a.revisao_id=r.id then 'REPROVADO' else coalesce(r.estado,'RASCUNHO') end,l.pedido::text,q.criado_em
 from public.compras_cotacao_rascunhos q left join lateral(select p.id from painel.gestao_pedido_interno p where p.cotacao_id=q.id order by p.id desc limit 1)i on true left join lateral(select rv.id,rv.estado from painel.gestao_pedido_revisoes rv where rv.cotacao_id=q.id order by rv.id desc limit 1)r on true left join painel.compras_resultado_automatico a on a.cotacao_id=q.id left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=q.id
 where q.tipo_pedido='Mercadoria' and (q.filial=any(public.compras_minhas_filiais()) or (q.filial='REDE' and cardinality(public.compras_minhas_filiais())=6)) and (i.id is not null or r.estado is not null or q.criado_por=auth.uid()) order by q.criado_em desc limit 200;
$function$;

-- The Master page reads exactly the same commitments as the atomic reservation.
create function public.compras_otb_saldo_reservado() returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare h jsonb; resultado jsonb;
begin
 if erp.master_ativo() is not true then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 h:=public.fn_gestao_otb_certificado_atual();
 if h is null or h->>'vigente' is distinct from 'true' then return null; end if;
 if (select sum(x.saldo) from jsonb_to_recordset(h->'linhas') x(saldo numeric))>floor((h->'tetos_3m'->0->>'teto')::numeric*85)/100
 or exists(select 1 from painel.gestao_pedido_reserva_financeira a
   join painel.gestao_cotacao_pedido_siscom s on s.cotacao_id=a.cotacao_id
   where a.competencia=(h->>'competencia')::date and a.limite_id<>(h->>'id')::bigint
   and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=a.id)) then
  return null;
 end if;
 with uso as (
  select x.linha,sum(x.valor) as total
  from painel.gestao_pedido_reserva_financeira r
  cross join lateral jsonb_to_recordset(r.linhas) x(linha int,valor numeric)
  where r.competencia=(h->>'competencia')::date
    and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r.id)
  group by x.linha
 )
 select jsonb_build_object('competencia',h->>'competencia','linhas',
  jsonb_agg(jsonb_build_object('linha',l.linha,'verba',l.saldo,'reservado',coalesce(u.total,0),'disponivel',l.saldo-coalesce(u.total,0)) order by l.linha))
 into resultado from jsonb_to_recordset(h->'linhas') l(linha int,saldo numeric)
 left join uso u using(linha);
 return resultado;
end $$;
revoke all on function public.compras_otb_saldo_reservado() from public,anon,authenticated;
grant execute on function public.compras_otb_saldo_reservado() to authenticated;
