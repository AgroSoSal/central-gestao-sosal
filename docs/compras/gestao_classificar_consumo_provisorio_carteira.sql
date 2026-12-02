-- Três itens de consumo/destinação incerta: classificação provisória somente gerencial.
-- Valores seguem integralmente na carteira e calendário de vencimentos.
set local statement_timeout='3s';
set local lock_timeout='1s';
with m(loja,pedido,sku,grupo,evidencia) as (values
 ('CAMPO GRANDE','9085','545','5.DESPESAS / USO E CONSUMO','descrição explícita uso/consumo; centro de custo não confirmado; SKU inativo'),
 ('PEDRO GOMES','772','106493','5.DESPESAS / USO E CONSUMO','gelo para uso e consumo em vacina; centro de custo não confirmado'),
 ('ANASTACIO','266','106487','5.DESPESAS / LOGISTICA / PNEUS','fornecedor de peças e acessórios de veículos; destinação frota presumida, confirmar se revenda')
)
insert into public.otb_zacarini238_manual_por_pedido(loja,pedido,produto_codigo,fornecedor_codigo,subgrupo,origem)
select a.loja,a.pedido,a.produto_codigo,a.fornecedor_codigo,m.grupo,'2026-12-02 | PROVISÓRIO, REVISAR DESTINAÇÃO: '||m.evidencia
from m join painel.alex_pedidos_em_aberto a on a.loja=m.loja and a.pedido=m.pedido and a.produto_codigo=m.sku
where a.fornecedor_codigo is not null and nullif(trim(a.grupo_subgrupo),'') is null
on conflict(loja,pedido,produto_codigo) do nothing;