begin;
create table painel.compras_pedidos_edicoes (
 revisao_id bigint primary key references painel.gestao_pedido_revisoes(id),
 cotacao_id bigint not null references public.compras_cotacao_rascunhos(id),
 editor uuid not null,
 itens_anteriores jsonb not null,
 total_anterior numeric not null,
 observacao_anterior text
);
alter table painel.compras_pedidos_edicoes enable row level security;
revoke all on painel.compras_pedidos_edicoes from public,anon,authenticated;

create function public.compras_comprador_alterar_pendente(p_id bigint,p_revisao bigint,p_acao text,p_itens jsonb,p_observacao text)
returns bigint language plpgsql security definer set search_path to '' set statement_timeout to '5s' set lock_timeout to '2s'
as $edit$
declare
 u uuid:=auth.uid(); q public.compras_cotacao_rascunhos%rowtype;
 current_rev bigint; current_state text; new_rev bigint;
 v_itens jsonb; v_total numeric; v_validas integer; v_header jsonb;
begin
 if u is null or p_id is null or p_revisao is null or p_acao is null or p_acao not in ('EDITAR','CANCELAR') then
  raise exception 'Solicitação inválida' using errcode='22023';
 end if;
 -- Mesmo bloqueio de linha usado na aprovação do Master.
 select * into q from public.compras_cotacao_rascunhos
 where id=p_id and criado_por=u and tipo_pedido='Mercadoria' and (filial=any(public.compras_minhas_filiais()) or (filial='REDE' and cardinality(public.compras_minhas_filiais())=6)) for update;
 if not found then raise exception 'Pedido não autorizado' using errcode='42501'; end if;
 select id,estado into current_rev,current_state from painel.gestao_pedido_revisoes where cotacao_id=p_id order by id desc limit 1;
 if current_rev is distinct from p_revisao or current_state is distinct from 'EM_REVISAO'
    or exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id)
    or exists(select 1 from painel.gestao_pedido_interno where cotacao_id=p_id)
    or exists(select 1 from painel.gestao_pedido_reserva_financeira f where f.cotacao_id=p_id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=f.id))
 then raise exception 'Pedido já alterado ou fora da revisão' using errcode='40001'; end if;

 if p_acao='CANCELAR' then
  if p_itens is not null or p_observacao is not null then raise exception 'Dados inesperados no cancelamento' using errcode='22023'; end if;
  insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por)
  values(p_id,'CANCELADO','Pedido cancelado pelo comprador antes da decisão do Master',u) returning id into new_rev;
  return new_rev;
 end if;

 if jsonb_typeof(p_itens) is distinct from 'array' or octet_length(p_itens::text)>16000 or length(coalesce(p_observacao,''))>500 then
  raise exception 'Confira os itens e as observações' using errcode='22023';
 end if;
 if jsonb_array_length(p_itens) not between 1 and 40 or exists(select 1 from jsonb_array_elements(p_itens) i where
      jsonb_typeof(i) is distinct from 'object' or jsonb_typeof(i->'index') is distinct from 'number'
      or (i->>'index') !~ '^[0-9]{1,2}$' or jsonb_typeof(i->'quantidade') is distinct from 'number'
      or jsonb_typeof(i->'preco') is distinct from 'number' or jsonb_typeof(i->'desconto') is distinct from 'number'
 ) then raise exception 'Itens inválidos' using errcode='22023'; end if;

 v_header:=q.itens#>'{0,cabecalho_web}';
 with linhas as (
  select x.idx,x.quantidade,x.preco,x.desconto,q.itens->x.idx old_item
  from jsonb_to_recordset(p_itens) as k("index" integer,quantidade numeric,preco numeric,desconto numeric)
  cross join lateral (select k."index" idx,k.quantidade,k.preco,k.desconto) x
  where x.idx between 0 and jsonb_array_length(q.itens)-1
   and (q.filial<>'REDE' or x.quantidade=(q.itens->x.idx->>'quantidade')::numeric)
   and x.quantidade between 1 and 100000000 and trunc(x.quantidade)=x.quantidade
   and x.preco between 0.0001 and 100000000 and x.desconto>=0 and x.desconto<100
 ), itens as (
  select idx,(old_item-'cabecalho_web')||jsonb_build_object('quantidade',quantidade,'custo_unitario',preco,'desconto_percentual',desconto) novo,
   round(quantidade*preco*(1-desconto/100),2) subtotal
  from linhas
 )
 select jsonb_agg(novo order by idx),sum(subtotal),count(distinct idx) into v_itens,v_total,v_validas from itens;
 if v_validas<>jsonb_array_length(p_itens) or v_total is null or v_total<=0 or v_total>100000000000
 then raise exception 'Itens inválidos ou duplicados' using errcode='22023'; end if;
 if v_header is not null then v_itens:=jsonb_set(v_itens,'{0,cabecalho_web}',v_header,true); end if;

 update public.compras_cotacao_rascunhos
 set itens=v_itens,total=v_total,observacao=nullif(btrim(p_observacao),'') where id=p_id;
 -- A nova revisão invalida a tela antiga do Alex; o gatilho preserva um número já atribuído.
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por)
 values(p_id,'EM_REVISAO','Pedido atualizado pelo comprador antes da decisão do Master',u) returning id into new_rev;
 insert into painel.compras_pedidos_edicoes(revisao_id,cotacao_id,editor,itens_anteriores,total_anterior,observacao_anterior)
 values(new_rev,p_id,u,q.itens,q.total,q.observacao);
 return new_rev;
end;
$edit$;
revoke all on function public.compras_comprador_alterar_pendente(bigint,bigint,text,jsonb,text) from public,anon;
grant execute on function public.compras_comprador_alterar_pendente(bigint,bigint,text,jsonb,text) to authenticated;
commit;
