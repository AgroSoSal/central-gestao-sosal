-- Gravação operacional em uma única transação. Não emite no SISCOM nem
-- transforma projeções indicativas em autorização financeira.
create table painel.gestao_pedido_operacao_requisicoes(
 usuario uuid not null,
 requisicao uuid not null,
 payload jsonb not null,
 cotacao_id bigint not null unique references public.compras_cotacao_rascunhos(id),
 pedido_interno_id bigint not null unique references painel.gestao_pedido_interno(id),
 criado_em timestamptz not null default now(),
 primary key(usuario,requisicao)
);
alter table painel.gestao_pedido_operacao_requisicoes enable row level security;
revoke all on painel.gestao_pedido_operacao_requisicoes from public,anon,authenticated;
create function public.fn_gestao_pedido_operacional_criar(p_requisicao uuid,p_filial text,p_itens jsonb,p_observacao text)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='15s' set lock_timeout='3s' as $$
declare u uuid:=(select auth.uid()); q bigint; e bigint; i bigint; payload jsonb; antigo painel.gestao_pedido_operacao_requisicoes%rowtype;
begin
 if u is null or not exists(select 1 from public.profiles where id=u and role='master' and ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_requisicao is null or p_filial is null or p_itens is null or jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'Dados obrigatórios' using errcode='22023'; end if;
 payload:=jsonb_build_object('filial',p_filial,'itens',p_itens,'observacao',p_observacao);
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_requisicao::text,0));
 select * into antigo from painel.gestao_pedido_operacao_requisicoes r where r.usuario=u and r.requisicao=p_requisicao;
 if found then
  if antigo.payload is distinct from payload then raise exception 'Requisição já utilizada com outros dados' using errcode='22023'; end if;
  return jsonb_build_object('cotacao_id',antigo.cotacao_id,'pedido_id',antigo.pedido_interno_id,'repetido',true);
 end if;
 if jsonb_array_length(p_itens) not between 1 and 40 or (select count(distinct x->>'produto_codigo') from jsonb_array_elements(p_itens) x)<>jsonb_array_length(p_itens) then raise exception 'Itens ausentes ou duplicados' using errcode='22023'; end if;
 if p_filial='REDE' and exists(select 1 from jsonb_array_elements(p_itens) x where case when jsonb_typeof(x->'rateio_filiais')='array' then jsonb_array_length(x->'rateio_filiais')<>6 or exists(select 1 from jsonb_array_elements(x->'rateio_filiais') a where case when jsonb_typeof(a)='number' then (a::text)::numeric<0 or trunc((a::text)::numeric)<>(a::text)::numeric else true end) or (select sum((a::text)::numeric) from jsonb_array_elements(x->'rateio_filiais') a) is distinct from (x->>'quantidade')::numeric else true end) then raise exception 'Rateio integral entre as seis filiais obrigatório para REDE' using errcode='22023'; end if;
 q:=public.fn_compras_salvar_cotacao_rascunho(p_filial,p_itens,p_observacao);
 e:=public.fn_gestao_pedido_revisao_registrar(q,0,'ENVIAR','Gravação operacional solicitada pelo comprador Master');
 e:=public.fn_gestao_pedido_revisao_registrar(q,e,'VALIDAR','Dados comerciais conferidos no registro operacional');
 i:=public.fn_gestao_pedido_interno_gravar(q,e,'Pedido gravado no planejamento; conferência financeira independente');
 insert into painel.gestao_pedido_operacao_requisicoes(usuario,requisicao,payload,cotacao_id,pedido_interno_id) values(u,p_requisicao,payload,q,i);
 return jsonb_build_object('cotacao_id',q,'pedido_id',i,'repetido',false);
end $$;
revoke all on function public.fn_gestao_pedido_operacional_criar(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_operacional_criar(uuid,text,jsonb,text) to authenticated;
create function public.fn_gestao_pedidos_operacionais_listar(p_limite integer default 100)
returns table(id bigint,cotacao_id bigint,filial text,competencia date,total numeric,fornecedor text,itens integer,estado text,pedido_siscom text,registrado_em timestamptz)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 return query select i.id,i.cotacao_id,i.filial,i.competencia,i.total,q.itens->0->>'fornecedor',jsonb_array_length(q.itens),
 case when l.pedido is not null then 'VINCULADO_SISCOM' when rv.estado='CANCELADO' then 'CANCELADO' when rv.id is distinct from i.revisao_id then 'DEVOLVIDO' when f.id is not null and e.reserva_id is null then 'RESERVA_FINANCEIRA' else 'REGISTRADO' end,
 l.pedido,i.registrado_em
 from painel.gestao_pedido_interno i join public.compras_cotacao_rascunhos q on q.id=i.cotacao_id
 left join lateral(select r.id,r.estado from painel.gestao_pedido_revisoes r where r.cotacao_id=i.cotacao_id order by r.id desc limit 1) rv on true
 left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=i.cotacao_id
 left join painel.gestao_pedido_reserva_financeira f on f.cotacao_id=i.cotacao_id
 left join painel.gestao_pedido_reserva_estorno e on e.reserva_id=f.id
 where i.id=(select max(z.id) from painel.gestao_pedido_interno z where z.cotacao_id=i.cotacao_id)
 order by i.id desc limit least(200,greatest(1,coalesce(p_limite,100)));
end $$;
revoke all on function public.fn_gestao_pedidos_operacionais_listar(integer) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedidos_operacionais_listar(integer) to authenticated;