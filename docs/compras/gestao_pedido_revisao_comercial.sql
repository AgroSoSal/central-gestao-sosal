-- Fluxo interno de revisão: não constitui autorização financeira, emissão SISCOM ou reserva de verba.
create table painel.gestao_pedido_revisoes (
 id bigint generated always as identity primary key,
 cotacao_id bigint not null references public.compras_cotacao_rascunhos(id),
 estado text not null check(estado in ('EM_REVISAO','DEVOLVIDO','CANCELADO','AGUARDANDO_VERBA')),
 motivo text not null check(length(trim(motivo)) between 5 and 500),
 registrado_por uuid not null,
 registrado_em timestamptz not null default now()
);
alter table painel.gestao_pedido_revisoes enable row level security;
revoke all on painel.gestao_pedido_revisoes from public,anon,authenticated;
create index on painel.gestao_pedido_revisoes(cotacao_id,id desc);
create function public.fn_gestao_pedido_revisoes_listar(p_id bigint)
returns table(id bigint,estado text,motivo text,registrado_em timestamptz)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if not exists(select 1 from public.compras_cotacao_rascunhos r where r.id=p_id and coalesce(r.tipo_pedido,'Mercadoria')='Mercadoria') then raise exception 'Cotação não encontrada' using errcode='22023'; end if;
 return query select a.id,a.estado,a.motivo,a.registrado_em from painel.gestao_pedido_revisoes a where a.cotacao_id=p_id order by a.id desc limit 50;
end $$;
revoke all on function public.fn_gestao_pedido_revisoes_listar(bigint) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_revisoes_listar(bigint) to authenticated;
create function public.fn_gestao_pedido_revisao_registrar(p_id bigint,p_esperado bigint,p_acao text,p_motivo text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='5s' set lock_timeout='2s' as $$
declare q public.compras_cotacao_rascunhos%rowtype; v_id bigint; v_estado text; v_novo text;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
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
end $$;
revoke all on function public.fn_gestao_pedido_revisao_registrar(bigint,bigint,text,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_revisao_registrar(bigint,bigint,text,text) to authenticated;