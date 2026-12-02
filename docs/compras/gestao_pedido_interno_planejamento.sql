-- Registro definitivo no planejamento interno (não é emissão fiscal, aprovação financeira ou autorização de compra).
create table painel.gestao_pedido_interno (
 id bigint generated always as identity primary key,
 cotacao_id bigint not null references public.compras_cotacao_rascunhos(id),
 revisao_id bigint not null unique references painel.gestao_pedido_revisoes(id),
 competencia date not null check(competencia=date_trunc('month',competencia)::date),
 filial text not null,
 total numeric(18,2) not null check(total>0),
 itens jsonb not null,
 motivo text not null check(length(trim(motivo)) between 5 and 500),
 registrado_por uuid not null,
 registrado_em timestamptz not null default now()
);
alter table painel.gestao_pedido_interno enable row level security;
revoke all on painel.gestao_pedido_interno from public,anon,authenticated;
create index on painel.gestao_pedido_interno(cotacao_id,id desc);
create index on painel.gestao_pedido_interno(competencia);
create function public.fn_gestao_pedido_interno_gravar(p_id bigint,p_revisao bigint,p_motivo text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='8s' set lock_timeout='2s' as $$
declare q public.compras_cotacao_rascunhos%rowtype; rev painel.gestao_pedido_revisoes%rowtype; v_id bigint; v_itens jsonb; v_total numeric;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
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
end $$;
revoke all on function public.fn_gestao_pedido_interno_gravar(bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_interno_gravar(bigint,bigint,text) to authenticated;
create function public.fn_gestao_pedido_interno_detalhar(p_id bigint)
returns table(id bigint,competencia date,total numeric,ativo boolean,registrado_em timestamptz)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 return query select i.id,i.competencia,i.total,(i.revisao_id=(select r.id from painel.gestao_pedido_revisoes r where r.cotacao_id=i.cotacao_id order by r.id desc limit 1) and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=i.cotacao_id)),i.registrado_em from painel.gestao_pedido_interno i where i.cotacao_id=p_id order by i.id desc limit 1;
end $$;
revoke all on function public.fn_gestao_pedido_interno_detalhar(bigint) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_interno_detalhar(bigint) to authenticated;
create function public.fn_gestao_pedido_interno_compromissos(p_inicio date,p_fim date)
returns table(competencia date,linha integer,subgrupo text,valor numeric)
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_inicio is null or p_fim is null or p_fim<p_inicio or p_fim>p_inicio+interval '12 months' then raise exception 'Período inválido' using errcode='22023'; end if;
 return query select i.competencia,x.linha,x.subgrupo,sum(x.valor) from painel.gestao_pedido_interno i cross join lateral jsonb_to_recordset(i.itens) x(linha integer,subgrupo text,valor numeric)
 where i.competencia between p_inicio and p_fim and i.revisao_id=(select r.id from painel.gestao_pedido_revisoes r where r.cotacao_id=i.cotacao_id order by r.id desc limit 1)
 and not exists(select 1 from painel.gestao_cotacao_pedido_siscom l where l.cotacao_id=i.cotacao_id)
 group by i.competencia,x.linha,x.subgrupo;
end $$;
revoke all on function public.fn_gestao_pedido_interno_compromissos(date,date) from public,anon,authenticated;
grant execute on function public.fn_gestao_pedido_interno_compromissos(date,date) to authenticated;