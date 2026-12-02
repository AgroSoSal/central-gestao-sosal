-- Baixa de reserva emitida: somente título pago real, seleção explícita
-- por responsável financeiro, sem editar os títulos importados.
create table painel.gestao_reserva_baixa (
 reserva_id bigint primary key references painel.gestao_pedido_reserva_financeira(id),
 cotacao_id bigint not null unique references public.compras_cotacao_rascunhos(id),
 valor numeric(18,2) not null check(valor>0),
 evidencia text not null check(length(trim(evidencia)) between 10 and 500),
 registrado_por uuid not null, registrado_em timestamptz not null default now()
);
create table painel.gestao_reserva_baixa_titulos (
 reserva_id bigint not null references painel.gestao_reserva_baixa(reserva_id),
 hash_linha text not null, ocorrencia_igual integer not null, importacao_id bigint not null,
 titulo text not null, parcela text not null, data_baixa date not null, valor_pago numeric not null,
 primary key(hash_linha,ocorrencia_igual)
);
alter table painel.gestao_reserva_baixa enable row level security;
alter table painel.gestao_reserva_baixa_titulos enable row level security;
revoke all on painel.gestao_reserva_baixa,painel.gestao_reserva_baixa_titulos from public,anon,authenticated;
create function public.fn_gestao_reserva_baixa_candidatos(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare r painel.gestao_pedido_reserva_financeira%rowtype; l painel.gestao_cotacao_pedido_siscom%rowtype; b painel.gestao_reserva_baixa%rowtype; j jsonb;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 select * into r from painel.gestao_pedido_reserva_financeira where cotacao_id=p_id;
 select * into l from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id;
 if r.id is null or l.cotacao_id is null or exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r.id) then return null; end if;
 select * into b from painel.gestao_reserva_baixa where reserva_id=r.id;
 if found then return jsonb_build_object('baixada',true,'valor',b.valor,'registrado_em',b.registrado_em,'candidatos','[]'::jsonb); end if;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into j from (
 select p.hash_linha||':'||p.ocorrencia_igual chave,p.titulo,p.parcela,p.data_baixa,p.valor_pago
 from painel.v_alex_rpa_pagos_ultimo_arquivo p where p.relatorio='fornecedores_pagos' and upper(trim(p.razao_social))=upper(trim(l.fornecedor)) and p.data_baixa between l.data_pedido and (now() at time zone 'America/Campo_Grande')::date and p.valor_pago>0 and p.titulo is not null and p.parcela is not null and p.hash_linha is not null and p.ocorrencia_igual is not null and not exists(select 1 from painel.gestao_reserva_baixa_titulos x where x.hash_linha=p.hash_linha and x.ocorrencia_igual=p.ocorrencia_igual) order by p.data_baixa desc,p.titulo,p.parcela limit 100
 ) t;
 return jsonb_build_object('baixada',false,'valor',r.total,'candidatos',j);
end $$;
revoke all on function public.fn_gestao_reserva_baixa_candidatos(bigint) from public,anon,authenticated;
grant execute on function public.fn_gestao_reserva_baixa_candidatos(bigint) to authenticated;
create function public.fn_gestao_reserva_baixar(p_id bigint,p_chaves text[],p_evidencia text)
returns bigint language plpgsql security definer set search_path='' set statement_timeout='10s' set lock_timeout='3s' as $$
declare r painel.gestao_pedido_reserva_financeira%rowtype; l painel.gestao_cotacao_pedido_siscom%rowtype; n integer; v numeric;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='master' and p.ativo) then raise exception 'Master ativo obrigatório' using errcode='42501'; end if;
 if p_id is null or coalesce(cardinality(p_chaves),0) not between 1 and 40 or (select count(distinct x) from unnest(p_chaves) x)<>cardinality(p_chaves) or p_evidencia is null or length(trim(p_evidencia)) not between 10 and 500 then raise exception 'Seleção ou evidência inválida' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(74231002);
 perform 1 from public.compras_cotacao_rascunhos where id=p_id for update;
 select * into r from painel.gestao_pedido_reserva_financeira where cotacao_id=p_id;
 select * into l from painel.gestao_cotacao_pedido_siscom where cotacao_id=p_id;
 if r.id is null or l.cotacao_id is null or exists(select 1 from painel.gestao_pedido_reserva_estorno e where e.reserva_id=r.id) then raise exception 'Reserva emitida obrigatória' using errcode='22023'; end if;
 if exists(select 1 from painel.gestao_reserva_baixa where reserva_id=r.id) then return r.id; end if;
 select count(*),sum(p.valor_pago) into n,v from painel.v_alex_rpa_pagos_ultimo_arquivo p where p.relatorio='fornecedores_pagos' and (p.hash_linha||':'||p.ocorrencia_igual)=any(p_chaves) and upper(trim(p.razao_social))=upper(trim(l.fornecedor)) and p.data_baixa between l.data_pedido and (now() at time zone 'America/Campo_Grande')::date and p.valor_pago>0 and p.titulo is not null and p.parcela is not null and not exists(select 1 from painel.gestao_reserva_baixa_titulos x where x.hash_linha=p.hash_linha and x.ocorrencia_igual=p.ocorrencia_igual);
 if n<>cardinality(p_chaves) or v is distinct from r.total then raise exception 'Títulos ausentes, utilizados, divergentes ou pagamento parcial' using errcode='22023'; end if;
 insert into painel.gestao_reserva_baixa(reserva_id,cotacao_id,valor,evidencia,registrado_por) values(r.id,p_id,v,trim(p_evidencia),(select auth.uid()));
 insert into painel.gestao_reserva_baixa_titulos select r.id,p.hash_linha,p.ocorrencia_igual,p.importacao_id,p.titulo,p.parcela,p.data_baixa,p.valor_pago from painel.v_alex_rpa_pagos_ultimo_arquivo p where p.relatorio='fornecedores_pagos' and (p.hash_linha||':'||p.ocorrencia_igual)=any(p_chaves) and upper(trim(p.razao_social))=upper(trim(l.fornecedor)) and p.data_baixa between l.data_pedido and (now() at time zone 'America/Campo_Grande')::date and p.valor_pago>0 and p.titulo is not null and p.parcela is not null;
 return r.id;
end $$;
revoke all on function public.fn_gestao_reserva_baixar(bigint,text[],text) from public,anon,authenticated;
grant execute on function public.fn_gestao_reserva_baixar(bigint,text[],text) to authenticated;