create table erp.comprador_filiais (
  usuario_id uuid not null references auth.users(id) on delete cascade,
  filial text not null check (filial in ('BDS','CG','RIO','CX','PG','AN')),
  primary key (usuario_id, filial)
);
alter table erp.comprador_filiais enable row level security;
revoke all on erp.comprador_filiais from public, anon, authenticated;

insert into erp.comprador_filiais (usuario_id,filial)
select c.usuario_id,f.filial from erp.cadastros_autorizados c
join auth.users u on u.id=c.usuario_id and lower(u.email)=c.email
cross join (values ('BDS'),('CG'),('RIO'),('CX'),('PG'),('AN')) f(filial)
where c.email='compras@agrososal.com.br' and c.area='compras' and c.status='ativado'
and u.email_confirmed_at is not null;

create function public.compras_minhas_filiais() returns text[]
language sql stable security definer set search_path=pg_catalog as $$
select coalesce(array_agg(f.filial order by f.filial),array[]::text[])
from erp.comprador_filiais f
join auth.users u on u.id=f.usuario_id
join erp.cadastros_autorizados c on c.usuario_id=u.id and c.email=lower(u.email)
where f.usuario_id=auth.uid() and u.email_confirmed_at is not null
  and (u.banned_until is null or u.banned_until<=now())
  and c.area='compras' and c.status='ativado' and erp.comprador_piloto_ativo() is true;
$$;
revoke all on function public.compras_minhas_filiais() from public, anon;
grant execute on function public.compras_minhas_filiais() to authenticated;

create function public.compras_comprador_carteira(p_filial text, p_busca text default '',p_pagina integer default 1)
returns table(filial text,pedido text,data_pedido date,fornecedor text,codigo text,produto text,quantidade numeric,recebido numeric,pendente numeric)
language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 return query select v.filial_nf,v.pedido,v.data_pedido,v.fornecedor_nome,v.produto_codigo,v.descricao,v.quantidade,v.quantidade_recebida,v.quantidade_pendente
 from painel.v_alex_pedidos_em_aberto v where v.filial_nf=p_filial
 and strpos(lower(concat_ws(' ',v.pedido,v.fornecedor_nome,v.produto_codigo,v.descricao)),lower(left(trim(coalesce(p_busca,'')),100)))>0
 order by v.data_pedido desc nulls last,v.pedido,v.importacao_id,v.linha_excel limit 50 offset ((greatest(1,least(coalesce(p_pagina,1),100000))-1)*50);
end; $$;
revoke all on function public.compras_comprador_carteira(text,text,integer) from public,anon;
grant execute on function public.compras_comprador_carteira(text,text,integer) to authenticated;

create table erp.comprador_envios (
 usuario_id uuid not null references auth.users(id), requisicao uuid not null,
 cotacao_id bigint not null unique references public.compras_cotacao_rascunhos(id),
 primary key(usuario_id,requisicao)
);
alter table erp.comprador_envios enable row level security;
revoke all on erp.comprador_envios from public,anon,authenticated;

create or replace function public.compras_comprador_gravar(p_requisicao uuid,p_filial text,p_fornecedor text,p_frete text,p_condicao text,p_entrega date,p_itens jsonb,p_observacao text,p_enviar boolean)
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=auth.uid(); itens jsonb; total numeric; cotacao bigint; v_fornecedor text; v_nome text; existente public.compras_cotacao_rascunhos%rowtype;
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 if p_requisicao is null or p_enviar is null or p_frete is null or p_frete not in ('CIF','FOB') or length(trim(coalesce(p_condicao,''))) not between 1 and 120 or p_entrega is null or length(coalesce(p_observacao,''))>500 or jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'Cabeçalho inválido' using errcode='22023'; end if;
 if jsonb_array_length(p_itens) not between 1 and 40 or octet_length(p_itens::text)>20000 then raise exception 'Revise os itens' using errcode='22023'; end if;
 select max(a.fornecedor_nome) into v_fornecedor from painel.alex_pedidos_em_aberto a where a.filial_nf=p_filial and a.fornecedor_codigo::text=p_fornecedor;
 if v_fornecedor is null then raise exception 'Fornecedor não localizado na filial' using errcode='22023'; end if;
 select c.nome into v_nome from erp.cadastros_autorizados c where c.usuario_id=u and c.status='ativado' and c.area='compras';
 with entrada as (select * from jsonb_to_recordset(p_itens) as x(codigo text,quantidade numeric,custo numeric))
 select jsonb_agg(jsonb_build_object('produto_codigo',e.codigo,'descricao',p.descricao,'quantidade',e.quantidade,'custo_unitario',e.custo,'desconto_percentual',0,'marca',p.marca,'fornecedor',v_fornecedor,'comprador',v_nome,'frete',p_frete,'condicao_pagamento',trim(p_condicao),'prazo_entrega_dias',greatest(p_entrega-current_date,0),'chegada_prevista',p_entrega,'rateio_filiais',null) order by e.codigo),sum(round(e.quantidade*e.custo,2))
 into itens,total from entrada e join painel.produtos p on p.produto_cod=e.codigo
 where e.quantidade between 1 and 100000000 and trunc(e.quantidade)=e.quantidade and e.custo>0 and e.custo<=100000000
 having count(*)=jsonb_array_length(p_itens) and count(distinct e.codigo)=count(*);
 if itens is null or total<=0 or total>100000000000 then raise exception 'Itens inválidos ou duplicados' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_requisicao::text,1));
 select m.cotacao_id into cotacao from erp.comprador_envios m where m.usuario_id=u and m.requisicao=p_requisicao;
 if cotacao is null then
   insert into public.compras_cotacao_rascunhos(filial,itens,total,observacao,criado_por) values(p_filial,itens,total,p_observacao,u) returning id into cotacao;
   insert into erp.comprador_envios values(u,p_requisicao,cotacao);
 else
   select * into existente from public.compras_cotacao_rascunhos where id=cotacao for update;
   if existente.filial<>p_filial or existente.itens is distinct from itens or existente.observacao is distinct from p_observacao then raise exception 'Requisição reutilizada com alterações' using errcode='22023'; end if;
 end if;
 if p_enviar and not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=cotacao) then
   insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(cotacao,'EM_REVISAO','Pedido enviado pelo comprador para análise do Master',u);
 end if;
 return cotacao;
end; $$;
revoke all on function public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean) from public,anon;
grant execute on function public.compras_comprador_gravar(uuid,text,text,text,text,date,jsonb,text,boolean) to authenticated;

create function public.compras_comprador_opcoes(p_filial text,p_busca text default '') returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare opcoes jsonb; termo text:=trim(left(coalesce(p_busca,''),100));
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 select jsonb_build_object('fornecedores',(select coalesce(jsonb_agg(to_jsonb(f) order by nome),'[]') from (select a.fornecedor_codigo::text codigo,max(a.fornecedor_nome) nome from painel.alex_pedidos_em_aberto a where a.filial_nf=p_filial and a.fornecedor_codigo is not null and a.fornecedor_nome is not null group by a.fornecedor_codigo) f),
 'produtos',(select coalesce(jsonb_agg(to_jsonb(prod) order by nome,codigo),'[]') from (select p.produto_cod codigo,p.descricao nome from painel.produtos p where length(termo)>=2 and strpos(lower(concat_ws(' ',p.produto_cod,p.descricao)),lower(termo))>0 order by p.descricao,p.produto_cod limit 40) prod)) into opcoes;
 return opcoes;
end; $$;
create function public.compras_comprador_meus_pedidos(p_filial text) returns table(id bigint,criado_em timestamptz,fornecedor text,total numeric,estado text)
language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 return query select q.id,q.criado_em,q.itens->0->>'fornecedor',q.total,coalesce((select r.estado from painel.gestao_pedido_revisoes r where r.cotacao_id=q.id order by r.id desc limit 1),'RASCUNHO') from public.compras_cotacao_rascunhos q where q.filial=p_filial and q.criado_por=auth.uid() and q.tipo_pedido='Mercadoria' order by q.id desc limit 100;
end; $$;
create function public.compras_comprador_enviar_rascunho(p_id bigint) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare cotacao bigint;
begin
 select q.id into cotacao from public.compras_cotacao_rascunhos q join erp.comprador_envios e on e.cotacao_id=q.id and e.usuario_id=auth.uid()
 where q.id=p_id and q.criado_por=auth.uid() and q.filial=any(public.compras_minhas_filiais()) for update of q;
 if cotacao is null then raise exception 'Rascunho não autorizado' using errcode='42501'; end if;
 if not exists(select 1 from painel.gestao_pedido_revisoes r where r.cotacao_id=cotacao) then
 insert into painel.gestao_pedido_revisoes(cotacao_id,estado,motivo,registrado_por) values(cotacao,'EM_REVISAO','Pedido enviado pelo comprador para análise do Master',auth.uid()); end if;
end; $$;
revoke all on function public.compras_comprador_opcoes(text,text),public.compras_comprador_meus_pedidos(text),public.compras_comprador_enviar_rascunho(bigint) from public,anon;
grant execute on function public.compras_comprador_opcoes(text,text),public.compras_comprador_meus_pedidos(text),public.compras_comprador_enviar_rascunho(bigint) to authenticated;

alter table erp.cadastros_autorizados add column compras_filiais text[] not null default '{}';
create function public.compras_convidar_com_filiais(p_email text,p_nome text,p_filiais text[]) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare convite jsonb;
begin
 if erp.admin_usuarios_ativo() is not true then raise exception 'Administração necessária' using errcode='42501'; end if;
 if coalesce(cardinality(p_filiais),0) not between 1 and 6 or array_position(p_filiais,null) is not null or not p_filiais <@ array['BDS','CG','RIO','CX','PG','AN'] then raise exception 'Filiais inválidas' using errcode='22023'; end if;
 convite:=public.erp_cadastro_comprador_criar(p_email,p_nome);
 update erp.cadastros_autorizados set compras_filiais=p_filiais where email=lower(trim(p_email)) and area='compras' and status='pendente';
 if not found then raise exception 'Convite de Compras não identificado'; end if;
 return convite;
end $$;
revoke all on function public.compras_convidar_com_filiais(text,text,text[]) from public,anon;
grant execute on function public.compras_convidar_com_filiais(text,text,text[]) to authenticated;
create function erp.compras_ativar_filiais() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.area='compras' and new.status='ativado' and old.status is distinct from 'ativado' and new.usuario_id is not null then
 insert into erp.comprador_filiais(usuario_id,filial) select new.usuario_id,f from unnest(new.compras_filiais) f on conflict do nothing;
 end if;
 if new.status='revogado' and old.area='compras' then delete from erp.comprador_filiais where usuario_id=old.usuario_id; end if;
 return new;
end $$;
revoke all on function erp.compras_ativar_filiais() from public,anon,authenticated;
create trigger compras_filiais_status after update of status on erp.cadastros_autorizados for each row execute function erp.compras_ativar_filiais();
create function public.compras_master_fila() returns table(cotacao bigint,revisao bigint,filial text,comprador text,fornecedor text,total numeric,itens jsonb,estado text)
language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if erp.master_ativo() is not true then raise exception 'Master necessário' using errcode='42501'; end if;
 return query select q.id,r.id,q.filial,c.nome,q.itens->0->>'fornecedor',q.total,q.itens,r.estado
 from erp.comprador_envios e join public.compras_cotacao_rascunhos q on q.id=e.cotacao_id
 join erp.cadastros_autorizados c on c.usuario_id=e.usuario_id
 join lateral(select rv.id,rv.estado from painel.gestao_pedido_revisoes rv where rv.cotacao_id=q.id order by rv.id desc limit 1) r on true
 where r.estado='EM_REVISAO' order by q.id desc limit 200;
end $$;
revoke all on function public.compras_master_fila() from public,anon;
grant execute on function public.compras_master_fila() to authenticated;
create function public.compras_comprador_previsao(p_filial text,p_pedido text,p_codigo text,p_data date) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare loja_origem text; antes public.compras_pedido_followups%rowtype; depois public.compras_pedido_followups%rowtype;
begin
 if (p_filial=any(public.compras_minhas_filiais())) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 if p_data is null then raise exception 'Informe a previsão'; end if;
 select min(a.loja) into loja_origem from painel.alex_pedidos_em_aberto a where a.filial_nf=p_filial and a.pedido=p_pedido and a.produto_codigo=p_codigo and a.quantidade_pendente>0 having count(distinct a.loja)=1;
 if loja_origem is null then raise exception 'Pedido pendente não localizado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(loja_origem,p_pedido,p_codigo)::text,0));
 if not exists(select 1 from "Só Sal".v_rpa_pedidos_compra p where (p.loja,p.pedido,p.produto_codigo)=(loja_origem,p_pedido,p_codigo)) or exists(select 1 from public.compras_pedido_decisoes d where (d.loja,d.pedido,d.produto_codigo)=(loja_origem,p_pedido,p_codigo) and d.decisao in ('Segurar','Cancelar')) then raise exception 'Pedido fora da carteira aprovada'; end if;
 select * into antes from public.compras_pedido_followups f where (f.loja,f.pedido,f.produto_codigo)=(loja_origem,p_pedido,p_codigo);
 if antes.previsao_entrega=p_data then return; end if;
 insert into public.compras_pedido_followups(loja,pedido,produto_codigo,previsao_entrega,status_entrega,atualizado_por)
 values(loja_origem,p_pedido,p_codigo,p_data,'Previsão informada',auth.uid())
 on conflict(loja,pedido,produto_codigo) do update set previsao_entrega=excluded.previsao_entrega,atualizado_em=clock_timestamp(),atualizado_por=excluded.atualizado_por returning * into depois;
 insert into public.compras_pedido_followups_auditoria(loja,pedido,produto_codigo,anterior,novo,alterado_por) values(loja_origem,p_pedido,p_codigo,case when antes.loja is not null then to_jsonb(antes)-'atualizado_por' end,to_jsonb(depois)-'atualizado_por',auth.uid());
end $$;
create function public.compras_comprador_rupturas(p_filial text,p_pagina integer default 1) returns table(codigo text,produto text,vendas_90d numeric,estoque numeric,outras_filiais jsonb) language plpgsql stable security definer set search_path=pg_catalog as $$
declare filiais text[]:=public.compras_minhas_filiais();
begin
 if (p_filial=any(filiais)) is not true then raise exception 'Filial não autorizada' using errcode='42501'; end if;
 return query with saldo as materialized(select e.produto_cod,e.filial,sum(e.qtde) qtde from painel.estoque e where e.filial=any(filiais) group by 1,2),
 vendas as (select a.produto_cod,sum(a.qtde_90d) qtd from painel.mv_abc_janelas a where a.loja=case p_filial when 'BDS' then 'Bandeirantes' when 'CG' then 'Campo Grande' when 'RIO' then 'Rio Verde' when 'CX' then 'Coxim' when 'PG' then 'Pedro Gomes' when 'AN' then 'Anastácio' end group by 1 having sum(a.qtde_90d)>0)
 select v.produto_cod,p.descricao,v.qtd::numeric,e.qtde::numeric,coalesce((select jsonb_object_agg(o.filial,o.qtde) from saldo o where o.produto_cod=v.produto_cod and o.filial<>p_filial and o.qtde>0),'{}'::jsonb)
 from vendas v join saldo e on e.produto_cod=v.produto_cod and e.filial=p_filial join painel.produtos p on p.produto_cod=v.produto_cod where e.qtde<=0 order by v.qtd desc,v.produto_cod limit 50 offset ((greatest(1,least(coalesce(p_pagina,1),100000))-1)*50);
end $$;
revoke all on function public.compras_comprador_previsao(text,text,text,date),public.compras_comprador_rupturas(text,integer) from public,anon;
grant execute on function public.compras_comprador_previsao(text,text,text,date),public.compras_comprador_rupturas(text,integer) to authenticated;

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
       '/rpc/compras_minhas_filiais',
       '/rpc/compras_reposicao_operacional',
       '/rpc/compras_comprador_opcoes',
       '/rpc/compras_comprador_carteira',
       '/rpc/compras_comprador_meus_pedidos',
       '/rpc/compras_comprador_rupturas',
       '/rpc/compras_comprador_gravar',
       '/rpc/compras_comprador_enviar_rascunho',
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
end $function$
;
