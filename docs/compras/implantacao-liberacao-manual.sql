-- Proposta de implantação do fluxo manual, revisão de segurança e homologação antes de produção.
-- Política: Master registra uma aprovação externa documentada do responsável financeiro.
-- Não cria reserva, não certifica OTB, não escreve no SISCOM.
begin;
create table if not exists painel.gestao_pedido_liberacao_manual (
 pedido_interno_id bigint primary key references painel.gestao_pedido_interno(id),
 responsavel text not null check (char_length(btrim(responsavel)) between 3 and 150),
 evidencia text not null check (char_length(btrim(evidencia)) between 10 and 500),
 registrado_por uuid not null,
 registrado_em timestamptz not null default now()
);
alter table painel.gestao_pedido_liberacao_manual enable row level security;
revoke all on painel.gestao_pedido_liberacao_manual from public, anon, authenticated;
create or replace function public.fn_gestao_pedido_liberacao_manual_status(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path to '' set statement_timeout to '5s'
as $function$
declare v jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 select jsonb_build_object('responsavel',m.responsavel,'evidencia',m.evidencia,'registrado_em',m.registrado_em,'pedido_interno_id',m.pedido_interno_id)
 into v from painel.gestao_pedido_liberacao_manual m join painel.gestao_pedido_interno i on i.id=m.pedido_interno_id
 where i.cotacao_id=p_id and i.revisao_id=(select r.id from painel.gestao_pedido_revisoes r where r.cotacao_id=p_id order by r.id desc limit 1);
 return v;
end $function$;
create or replace function public.fn_gestao_pedido_liberacao_manual_registrar(p_id bigint,p_responsavel text,p_evidencia text,p_confirmacao boolean)
returns bigint language plpgsql security definer set search_path to '' set statement_timeout to '8s' set lock_timeout to '2s'
as $function$
declare u uuid:=(select auth.uid()); q public.compras_cotacao_rascunhos%rowtype; i painel.gestao_pedido_interno%rowtype; rev painel.gestao_pedido_revisoes%rowtype;
begin
 if u is null or not exists(select 1 from public.profiles p where p.id=u and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_id is null or p_confirmacao is distinct from true or p_responsavel is null or char_length(btrim(p_responsavel)) not between 3 and 150 or p_evidencia is null or char_length(btrim(p_evidencia)) not between 10 and 500 then raise exception 'Responsável e evidência de aprovação obrigatórios' using errcode='22023'; end if;
 select * into q from public.compras_cotacao_rascunhos where id=p_id and coalesce(tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found or q.filial not in ('BDS','CG','RIO','CX','PG','AN') then raise exception 'Pedido de filial individual obrigatório; rede requer divisão por filial' using errcode='22023'; end if;
 select * into rev from painel.gestao_pedido_revisoes where cotacao_id=p_id order by id desc limit 1;
 select * into i from painel.gestao_pedido_interno where cotacao_id=p_id order by id desc limit 1;
 if rev.estado is distinct from 'AGUARDANDO_VERBA' or i.id is null or i.revisao_id is distinct from rev.id or i.total is distinct from q.total or i.total<=0 then raise exception 'Pedido interno vigente e revisado obrigatório' using errcode='22023'; end if;
 if exists(select 1 from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id) then raise exception 'Pedido já vinculado' using errcode='22023'; end if;
 if exists(select 1 from painel.gestao_pedido_reserva_financeira f where f.cotacao_id=p_id) then raise exception 'Pedido com histórico de reserva: conferir financeiro' using errcode='22023'; end if;
 insert into painel.gestao_pedido_liberacao_manual(pedido_interno_id,responsavel,evidencia,registrado_por)
 values(i.id,btrim(p_responsavel),btrim(p_evidencia),u);
 return i.id;
end $function$;
revoke all on function public.fn_gestao_pedido_liberacao_manual_status(bigint) from public,anon;
revoke all on function public.fn_gestao_pedido_liberacao_manual_registrar(bigint,text,text,boolean) from public,anon;
grant execute on function public.fn_gestao_pedido_liberacao_manual_status(bigint) to authenticated;
grant execute on function public.fn_gestao_pedido_liberacao_manual_registrar(bigint,text,text,boolean) to authenticated;
CREATE OR REPLACE FUNCTION public.fn_gestao_cotacao_vincular_siscom(p_id bigint, p_pedido text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
 SET lock_timeout TO '2s'
AS $function$
declare q public.compras_cotacao_rascunhos%rowtype; v_loja text; v_fornecedor text; v_import bigint; v_data date; v_total numeric; v_count bigint; v_ok boolean; v_estado text;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_pedido is null or length(trim(p_pedido)) not between 1 and 100 then raise exception 'Número inválido' using errcode='22023'; end if;
 select * into q from public.compras_cotacao_rascunhos r where r.id=p_id and coalesce(r.tipo_pedido,'Mercadoria')='Mercadoria' for update;
 if not found then raise exception 'Cotação inexistente' using errcode='22023'; end if;
 select r.estado into v_estado from painel.gestao_pedido_revisoes r where r.cotacao_id=p_id order by r.id desc limit 1;
 if v_estado is distinct from 'AGUARDANDO_VERBA' then raise exception 'Revisão comercial obrigatória' using errcode='22023'; end if;
 -- Revisão comercial não é aprovação financeira. O vínculo só pode prosseguir
 -- para o pedido interno vigente com liberação manual documentada ou reserva válida.
 if not exists(
   select 1 from painel.gestao_pedido_interno i
   where i.cotacao_id=p_id and i.revisao_id=(select r.id from painel.gestao_pedido_revisoes r where r.cotacao_id=p_id order by r.id desc limit 1)
   and (exists(select 1 from painel.gestao_pedido_liberacao_manual m where m.pedido_interno_id=i.id)
        or exists(select 1 from painel.gestao_pedido_reserva_financeira f where f.cotacao_id=p_id and not exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=f.id)))
 ) then raise exception 'Liberação financeira documentada obrigatória' using errcode='22023'; end if;
 v_loja:=case q.filial when 'BDS' then 'SO SAL' when 'CG' then 'CAMPO GRANDE' when 'RIO' then 'RIO VERDE' when 'CX' then 'COXIM' when 'PG' then 'PEDRO GOMES' when 'AN' then 'ANASTACIO' end;
 if v_loja is null then raise exception 'Vínculo somente para filial individual' using errcode='22023'; end if;
 select min(trim(i->>'fornecedor')) into v_fornecedor from jsonb_array_elements(q.itens) i;
 if v_fornecedor is null or (select count(distinct lower(trim(i->>'fornecedor'))) from jsonb_array_elements(q.itens) i)<>1 then raise exception 'Fornecedor inválido' using errcode='22023'; end if;
 select count(*),min(r.importacao_id),min(r.data_pedido),sum(round(r.valor_total_calculado,2)),bool_and(r.data_pedido is not null and r.data_pedido>=(q.criado_em at time zone 'America/Campo_Grande')::date and r.fornecedor_nome is not null and lower(trim(r.fornecedor_nome))=lower(v_fornecedor) and r.produto_codigo is not null and r.quantidade>0 and r.valor_total_calculado is not null)
 into v_count,v_import,v_data,v_total,v_ok from painel.v_alex_rpa_pedidos_ultimo_arquivo r where r.loja_origem=v_loja and r.pedido=trim(p_pedido);
 if v_count=0 or v_ok is distinct from true or v_total is distinct from q.total then raise exception 'Pedido ausente ou divergente: fornecedor, data ou total' using errcode='22023'; end if;
 if exists(with esperado as (
 select i->>'produto_codigo' codigo,sum((i->>'quantidade')::numeric) quantidade,sum(round((i->>'quantidade')::numeric*(i->>'custo_unitario')::numeric*(1-(i->>'desconto_percentual')::numeric/100),2)) valor from jsonb_array_elements(q.itens) i group by 1
 ), real as (
 select r.produto_codigo codigo,sum(r.quantidade) quantidade,sum(round(r.valor_total_calculado,2)) valor from painel.v_alex_rpa_pedidos_ultimo_arquivo r where r.loja_origem=v_loja and r.pedido=trim(p_pedido) group by 1
 ) select 1 from esperado e full join real r using(codigo) where e.quantidade is distinct from r.quantidade or e.valor is distinct from r.valor) then raise exception 'Itens, quantidades ou valores divergentes' using errcode='22023'; end if;
 insert into painel.gestao_cotacao_pedido_siscom(cotacao_id,loja,pedido,importacao_id,data_pedido,fornecedor,valor_calculado,registrado_por)
 values(p_id,v_loja,trim(p_pedido),v_import,v_data,v_fornecedor,v_total,(select auth.uid()));
 return p_id;
end $function$;
CREATE OR REPLACE FUNCTION public.fn_gestao_pedidos_operacionais_listar(p_limite integer DEFAULT 100)
 RETURNS TABLE(id bigint, cotacao_id bigint, filial text, competencia date, total numeric, fornecedor text, itens integer, estado text, pedido_siscom text, registrado_em timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 return query select i.id,i.cotacao_id,i.filial,i.competencia,i.total,q.itens->0->>'fornecedor',jsonb_array_length(q.itens),
 case when l.pedido is not null then 'VINCULADO_SISCOM' when rv.estado='CANCELADO' then 'CANCELADO' when rv.id is distinct from i.revisao_id then 'DEVOLVIDO' when f.id is not null and e.reserva_id is null then 'RESERVA_FINANCEIRA' when exists(select 1 from painel.gestao_pedido_liberacao_manual m where m.pedido_interno_id=i.id) then 'LIBERADO_MANUAL' else 'REGISTRADO' end,
 l.pedido,i.registrado_em
 from painel.gestao_pedido_interno i join public.compras_cotacao_rascunhos q on q.id=i.cotacao_id
 left join lateral(select r.id,r.estado from painel.gestao_pedido_revisoes r where r.cotacao_id=i.cotacao_id order by r.id desc limit 1) rv on true
 left join painel.gestao_cotacao_pedido_siscom l on l.cotacao_id=i.cotacao_id
 left join painel.gestao_pedido_reserva_financeira f on f.cotacao_id=i.cotacao_id
 left join painel.gestao_pedido_reserva_estorno e on e.reserva_id=f.id
 where i.id=(select max(z.id) from painel.gestao_pedido_interno z where z.cotacao_id=i.cotacao_id)
 order by i.id desc limit least(200,greatest(1,coalesce(p_limite,100)));
end $function$;
commit;
