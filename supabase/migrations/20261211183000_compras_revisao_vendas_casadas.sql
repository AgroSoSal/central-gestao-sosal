-- Pilot only. No need, order, OTB, purchase or sale record is updated by this migration.
create table erp.compras_vendas_casadas_revisoes (
  filial text not null check (filial in ('AN','BDS','CG','CX','PG','RIO')),
  codigo text not null,
  dia_venda date not null,
  produto text not null,
  venda_qtd numeric not null check (venda_qtd > 0),
  mediana_qtd numeric not null check (mediana_qtd > 0),
  dia_compra date not null,
  compra_qtd numeric not null check (compra_qtd > 0),
  confianca text not null check (confianca in ('ALTA','MEDIA')),
  decisao text not null check (decisao in ('CONFIRMADA','DESCARTADA')),
  qtd_confirmada numeric,
  motivo text not null check (length(motivo) <= 500),
  decidido_por uuid not null,
  decidido_em timestamptz not null default now(),
  primary key (filial,codigo,dia_venda),
  check ((decisao='CONFIRMADA' and qtd_confirmada is not null and qtd_confirmada > 0
    and qtd_confirmada <= venda_qtd and scale(qtd_confirmada) <= 3)
    or (decisao='DESCARTADA' and qtd_confirmada is null))
);
create index compras_vc_revisoes_data_idx on erp.compras_vendas_casadas_revisoes (decidido_em desc,filial,codigo);
alter table erp.compras_vendas_casadas_revisoes enable row level security;
revoke all on erp.compras_vendas_casadas_revisoes from public,anon,authenticated;

create function erp.compras_vc_escopo()
returns table(perfil text,filiais text[]) language plpgsql stable security definer set search_path='' as $$
declare v_filiais text[];
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid()
   and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then return; end if;
 if erp.master_ativo() is true then
  return query select 'master'::text,array['AN','BDS','CG','CX','PG','RIO']; return;
 end if;
 v_filiais:=public.compras_minhas_filiais();
 if 'REDE'=any(v_filiais) then v_filiais:=array['AN','BDS','CG','CX','PG','RIO']; end if;
 v_filiais:=array(select distinct f from unnest(v_filiais) as x(f) where f in ('AN','BDS','CG','CX','PG','RIO') order by f);
 if cardinality(v_filiais)>0 then return query select 'comprador'::text,v_filiais; end if;
end $$;

-- Window, matching thresholds and median-with-outlier-trim originate in SISCOM Novo,
-- Operações Diretas, parametros_gestao.json. Limit this pilot to revenda groups in Compras.
-- A compatible purchase is evidence, not a confirmed link or an allocated quantity.
create function erp.compras_vc_detectar(p_base date,p_filiais text[],p_codigo text default null,p_dia date default null)
returns table(filial text,codigo text,dia_venda date,produto text,venda_qtd numeric,mediana_qtd numeric,dia_compra date,compra_qtd numeric,confianca text)
language sql stable set search_path='' as $$
 with vendas as materialized (
   select v.filial,v.produto_cod as codigo,v.data as dia, sum(v.qtde) as qtd,sum(v.vda_bruta) as bruto
   from painel.vendas v where v.filial=any(p_filiais) and v.data between p_base-89 and p_base
     and (p_codigo is null or v.produto_cod=p_codigo) and v.visao='vendido' and v.dev is false
   group by v.filial,v.produto_cod,v.data having sum(v.qtde)>0
 ), ranqueadas as (
   select v.*,row_number() over(partition by v.filial,v.codigo order by v.qtd desc,v.dia desc) as rn,
          count(*) over(partition by v.filial,v.codigo) as n
   from vendas v
 ), medianas as (
   select v.filial,v.codigo,(percentile_cont(0.5) within group(order by v.qtd)
     filter(where v.n=1 or v.rn>1))::numeric as mediana
   from ranqueadas v group by v.filial,v.codigo
 ), pares as (
   select v.filial,v.codigo,v.dia,coalesce(cad.nome,v.codigo) as produto,v.qtd,v.bruto,m.mediana,
          pc.data as compra_dia,pc.qtd as compra_qtd,pc.qtd/v.qtd as razao
   from vendas v
   join medianas m using(filial,codigo)
   join lateral (
    select max(nullif(btrim(p.descricao),'')) as nome
    from painel.produtos p where p.produto_cod=v.codigo
     and upper(btrim(p.grupo_subgrupo)) ~ '^[234]\.'
     and upper(btrim(p.grupo_subgrupo)) not like '3.OUTROS / PRODUTO ACABADO%'
    having count(*)>0
   ) cad on true
   join lateral (
    select c.data,sum(c.qtde) qtd from painel.compras c
    where c.filial=v.filial and c.produto_cod=v.codigo
     and c.data between v.dia-2 and least(p_base,v.dia+7) and c.tipo='cpa'
     and c.dev is false and c.operacao='COMPRA DE MERCADORIA'
    group by c.data having sum(c.qtde)>0
    order by abs(sum(c.qtde)/v.qtd-1),abs(c.data-v.dia),c.data limit 1
   ) pc on true
   where v.bruto>=5000 and (p_dia is null or v.dia=p_dia)
 )
 select p.filial,p.codigo,p.dia,p.produto,p.qtd,p.mediana,p.compra_dia,p.compra_qtd,
   case when p.razao between 0.90 and 1.10 and p.bruto>=10000 and p.qtd>=p.mediana*2 then 'ALTA' else 'MEDIA' end
 from pares p where p.razao between 0.80 and 1.20
$$;

create function public.compras_vc_contexto() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('perfil',s.perfil,'filiais',s.filiais,
  'data_base',((now() at time zone 'America/Campo_Grande')::date-1))
 from erp.compras_vc_escopo() s
$$;

create function public.compras_vc_listar(p_filial text default null,p_situacao text default 'PENDENTE',p_pagina int default 0)
returns table(filial text,codigo text,dia_venda date,produto text,venda_qtd numeric,mediana_qtd numeric,dia_compra date,compra_qtd numeric,confianca text,decisao text,qtd_confirmada numeric,motivo text,decidido_em timestamptz)
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare
 v_filiais text[];
 v_base date:=(now() at time zone 'America/Campo_Grande')::date-1;
 v_offset int:=greatest(0,least(coalesce(p_pagina,0),9999))*30;
begin
 select s.filiais into v_filiais from erp.compras_vc_escopo() s;
 if v_filiais is null or (p_filial is not null and not (p_filial=any(v_filiais))) then
   raise exception 'Acesso não autorizado' using errcode='42501';
 end if;
 if p_filial is not null then v_filiais:=array[p_filial]; end if;
 if p_situacao='PENDENTE' then
  return query select x.*,p_situacao,null::numeric,null::text,null::timestamptz
   from erp.compras_vc_detectar(v_base,v_filiais) x
   where not exists(select 1 from erp.compras_vendas_casadas_revisoes d where
    d.filial=x.filial and d.codigo=x.codigo and d.dia_venda=x.dia_venda)
   order by x.dia_venda desc,x.confianca,x.filial,x.codigo limit 31 offset v_offset;
 elsif p_situacao in ('CONFIRMADA','DESCARTADA') then
  return query select d.filial,d.codigo,d.dia_venda,d.produto,d.venda_qtd,d.mediana_qtd,d.dia_compra,d.compra_qtd,d.confianca,d.decisao,d.qtd_confirmada,d.motivo,d.decidido_em
  from erp.compras_vendas_casadas_revisoes d where d.filial=any(v_filiais) and d.decisao=p_situacao
  order by d.decidido_em desc,d.filial,d.codigo,d.dia_venda desc limit 31 offset v_offset;
 else raise exception 'Situação inválida' using errcode='22023';
 end if;
end $$;

create function public.compras_vc_revisar(p_filial text,p_codigo text,p_dia date,p_decisao text,p_quantidade numeric,p_motivo text)
returns boolean
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare
 v_perfil text; v_filiais text[];
 v_base date:=(now() at time zone 'America/Campo_Grande')::date-1;
 v_cand record;
 v_motivo text:=btrim(coalesce(p_motivo,''));
begin
 select s.perfil,s.filiais into v_perfil,v_filiais from erp.compras_vc_escopo() s;
 if v_perfil is distinct from 'comprador' or (p_filial=any(v_filiais)) is distinct from true then
   raise exception 'Acesso não autorizado' using errcode='42501';
 end if;
 if p_codigo is null or length(p_codigo) not between 1 and 80 or p_dia is null or not (p_dia between v_base-89 and v_base)
  or p_decisao is null or p_decisao not in ('CONFIRMADA','DESCARTADA') or length(v_motivo)>500
  or (p_decisao='DESCARTADA' and p_quantidade is not null)
  or (p_decisao='CONFIRMADA' and (p_quantidade is null or not (p_quantidade>0 and p_quantidade<=1000000000) or scale(p_quantidade)>3))
  then raise exception 'Dados inválidos' using errcode='22023'; end if;
 select c.* into v_cand from erp.compras_vc_detectar(v_base,array[p_filial],p_codigo,p_dia) c;
 if not found or (p_decisao='CONFIRMADA' and p_quantidade>v_cand.venda_qtd) then
  raise exception 'Candidata ou quantidade inválida' using errcode='22023';
 end if;
 insert into erp.compras_vendas_casadas_revisoes(filial,codigo,dia_venda,produto,venda_qtd,mediana_qtd,dia_compra,compra_qtd,confianca,decisao,qtd_confirmada,motivo,decidido_por)
 values(v_cand.filial,v_cand.codigo,v_cand.dia_venda,v_cand.produto,v_cand.venda_qtd,v_cand.mediana_qtd,v_cand.dia_compra,v_cand.compra_qtd,v_cand.confianca,p_decisao,p_quantidade,v_motivo,auth.uid())
 on conflict(filial,codigo,dia_venda) do nothing;
 return found;
end $$;

revoke all on function erp.compras_vc_escopo(),erp.compras_vc_detectar(date,text[],text,date),
 public.compras_vc_contexto(),public.compras_vc_listar(text,text,int),public.compras_vc_revisar(text,text,date,text,numeric,text)
 from public,anon,authenticated;
grant execute on function public.compras_vc_contexto(),public.compras_vc_listar(text,text,int),
 public.compras_vc_revisar(text,text,date,text,numeric,text) to authenticated;
