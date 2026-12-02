-- Classificações gerenciais inferidas de famílias inequívocas já cadastradas.
-- Preserva as classificações anteriores e o cadastro SISCOM.
with regras as (
 select * from (values
 ('^BRINCO (AMARELO|VERMELHO) BHL/SER GRAVADO [MG] -','3.OUTROS / DIVERSOS','família BHL/SER gravado, 68 SKUs coincidentes'),
 ('^BRINCOS MEDIO NUMERADO PERSONALIZADO M$','3.OUTROS / DIVERSOS','família de brincos personalizados do cadastro'),
 ('^FUNGICIDA (ORQUESTRA|FOX XPRO) 20LT$','4.PASTAGEM / PRODUTOS AGRICOLAS C/ RECEITUA','fungicidas no grupo receituário; nomenclatura legada Zacarini'),
 ('^CALFOMAG 500 ML$','2.LINHA SAÚDE / MEDICAMENTOS GERAL','CALFOMAG 200ML no cadastro'),
 ('^TICK GARD POUR ON 1 L$','2.LINHA SAÚDE / MOSQUICIDAS E CARRAPATICIDAS / POUR ON','TICK GARD POUR ON 5 L no cadastro'),
 ('^CHURRASQUEIRA GAUCHA PEQUENA$','3.OUTROS / ULTILIDADES DOMESTICAS','churrasqueiras rotativas no cadastro'),
 ('^INOCULANTE SILO (MILHO|PASTO) 200GR$','2.LINHA SAÚDE / MEDICAMENTOS GERAL','família inoculantes de silagem no cadastro')
 ) r(padrao,grupo,evidencia)
), candidatos as (
 select distinct trim(a.produto_codigo) sku,r.grupo,r.evidencia
 from painel.alex_pedidos_em_aberto a join regras r on trim(a.descricao)~*r.padrao
 where nullif(trim(a.grupo_subgrupo),'') is null
 and not exists(select 1 from painel.produtos p where trim(p.produto_cod)=trim(a.produto_codigo) and nullif(trim(p.grupo_subgrupo),'') is not null)
 and exists(select 1 from painel.produtos p where p.grupo_subgrupo=r.grupo)
)
insert into public.otb_cadastro_zacarini238_manual_por_sku(produto_codigo,subgrupo,origem)
select sku,grupo,'2026-12-02 | Inferência gerencial, não alteração SISCOM: '||evidencia
from candidatos on conflict(produto_codigo) do nothing;