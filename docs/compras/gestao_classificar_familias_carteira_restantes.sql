-- Classificação gerencial inferida por descrição, família e fornecedor.
-- Não altera cadastro SISCOM, nem decisões, valores ou quantidades dos pedidos.
set local statement_timeout='3s';
set local lock_timeout='1s';
with m(sku,grupo,evidencia) as (values
 ('103639','3.OUTROS / ARAMES E ACESSORIOS','arames GERDAU e similares ELECTRO 1000 M do cadastro'),
 ('200189','2.LINHA SAÚDE / MEDICAMENTOS GERAL','FOSFORANTE B12 100ML e fornecedor laboratório BIO-VET'),
 ('200190','2.LINHA SAÚDE / MEDICAMENTOS GERAL','mesma família MAXIFOS B12, embalagem 250 ML'),
 ('200188','2.LINHA SAÚDE / MEDICAMENTOS GERAL','produto veterinário fornecedor J.A. Saúde Animal; grupo geral provisório'),
 ('105329','5.DESPESAS / SERVIÇOS','descrição prestação de serviços; grupo existente na referência Zacarini'),
 ('106448','3.OUTROS / SELARIA','capas de chuva boiadeiras reforçadas e fornecedor de selaria'),
 ('106409','3.OUTROS / FERRAMENTAS','tesouras não cirúrgicas no cadastro e fornecedor TRAPP'),
 ('106430','5.DESPESAS / ADMINISTRATIVO / SISTEMAS SOFTWARE','descrição sistemas software / serviço TI; grupo da referência SKU 106370')
)
insert into public.otb_cadastro_zacarini238_manual_por_sku(produto_codigo,subgrupo,origem)
select sku,grupo,'2026-12-02 | Inferência gerencial revisável: '||evidencia
from m where exists(select 1 from painel.alex_pedidos_em_aberto a where a.produto_codigo=m.sku and nullif(trim(a.grupo_subgrupo),'') is null)
and not exists(select 1 from painel.produtos p where p.produto_cod=m.sku and nullif(trim(p.grupo_subgrupo),'') is not null)
on conflict(produto_codigo) do nothing;
with m(loja,pedido,sku,grupo,evidencia) as (values
 ('SO SAL','13565','106437','5.DESPESAS / SERVIÇOS','taxa/serviço CRMV; grupo geral provisório'),
 ('CAMPO GRANDE','9407','106437','5.DESPESAS / SERVIÇOS','taxa SEFAZ; grupo geral provisório, classificação fiscal a revisar'),
 ('CAMPO GRANDE','9413','106437','5.DESPESAS / ADMINISTRATIVO / ANALISE SEMENTES','fornecedor SEMINAL ANALISE DE SEMENTES; referência SKU 106361')
)
insert into public.otb_zacarini238_manual_por_pedido(loja,pedido,produto_codigo,fornecedor_codigo,subgrupo,origem)
select a.loja,a.pedido,a.produto_codigo,a.fornecedor_codigo,m.grupo,'2026-12-02 | Inferência gerencial revisável: '||m.evidencia
from m join painel.alex_pedidos_em_aberto a on a.loja=m.loja and a.pedido=m.pedido and a.produto_codigo=m.sku
where a.fornecedor_codigo is not null and nullif(trim(a.grupo_subgrupo),'') is null
on conflict(loja,pedido,produto_codigo) do nothing;