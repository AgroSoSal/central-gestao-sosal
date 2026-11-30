# Equivalência funcional Zacarini 2.3.8 — 30/11/2026
Fonte oficial: Gestão Zacarini - Painel 2.3.8(1).xlsx, SHA-256 1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d. 63 abas, 39 visíveis e 24 ocultas. O ERP opera exclusivamente com Supabase; importação de referência é uma fotografia, não dependência do Excel.

## Entregue nesta rodada
- ABC Estoque × DDE (aba ABCEstoque_DDE, B7:B17 e D:W): quantidade projetada = crescimento limitado 0–4 × próximos 90d ano passado + últimos 90d de Anastácio; crescimento por produto, fallback subgrupo, depois 1. Comparáveis BDS/CG/PG/RIO; CX/AN usam rede. Ajustes adicionais em zero como na referência. Venda e margem por unidade com fallback AA; custo próprio de referência existente 2.3.7, falta confrontar lista 2.3.8; matéria-prima excluída de ABC e alertas. Acumulado positivo incluindo empates; corte <=80/95; DDE monetário por curva e alerta por quantidade >60 dias. Testado rede e CG com MV 28/11. Universo de produtos da base atual, não igual ao universo da pasta histórica; necessidade de validar integridade e classificação antes de alterar OTB/listas operacionais. Não foi homologado.
- Estoque_Mensal: 40 agregações de 720 linhas (600 rede,120 lojas), 10 meses da rede, 30 posições loja/mês. Filiais incompletas: campos não preenchidos ficam nulos. Rede não soma lojas; separado da série diária. Outubro: estoque 23.842.050,00; consignado deduzido 1.886.679,73; CMV previsto 33.092.553,05; excesso 6.063.825,80; parado estimado 12.505.351,88.
- DRE 2026: 18 rubricas monetárias principais do mês selecionado setembro, acumulado e ano completo, fotografia sem alterar números do SISCOM.
- Orçamento 2027: 12 competências das rubricas consolidadas; subtotais recompostos e somas anuais batem com P7/P25/P29/P32: receita 147.419.100; EBITDA 15.495.523; lucro líquido 13.305.034; resultado após investimentos 7.859.002. Não confundir orçamento de receita com total de venda por loja 177.354.248, que inclui expansão.
- Dívidas: 12 meses de juros, amortizações, captações, serviço e fluxo líquido (aba Dívidas linhas 6–10).
- Fluxo Previsto x Real: 5 semanas da aba, 4 realizadas. Datas sobrepostas da fonte mantidas. Não somar semanas ou inventar realizado.
- Novas tabelas RLS, sem acesso direto anon/auth; três RPCs Master, sem EXECUTE anon. Nenhuma alteração nas tabelas originais ou no cálculo oficial de OTB.

## Matriz de cobertura e aceite restante
| Grupo de abas | Estado |
|---|---|
| Início / Dashboard / Leia-me | Telas e manual existentes; validar indicadores e alarmes de referência. |
| Painel Caixa / Fluxo de Caixa / Projeção 12M / Premissas 12M | Implementações anteriores; homologar 26 semanas, cenários e trava com fontes reais. |
| Dívidas / Fluxo Previsto x Real / Fluxo_Histórico | Referência mensal/semanal integrada; contratos por instituição, fotografia automática e realizado conciliado pendentes. |
| Receber Vencidos / Inadimplência | Carteira e safra existentes; PDD, cobrança por título e prestador, regras de exclusão e aceite pendentes. |
| Empresas do Grupo / Extratos_Grupo / PC_Extrato / Extratos_Bancos / Extratos_Out26 | Extratos parciais existentes; eliminação de transferências e despesas econômicas reais pendentes. |
| Painel OTB / OTB / Verba Comprador | Motor anterior e testes de regressão 2.3.8; teto oficial bloqueado; conciliar dados, MP, vencimentos e segunda etapa de corte. |
| Plano de Estoque / Pedidos de Compra / Atendimento Fornecedor / Produção Própria | Telas existentes; conferir regras, custos e operações; não liberar sem alçada. |
| Estoque Parado / Liquidação Lojas / Liquidação Linhas / ABCEstoque_DDE / Liq_Base / Liq_Rede / Forn_Base | ABC margem previsto novo, listas antigas ainda não migradas à mesma regra; comparar universo, DDE, custos e alertas por SKU. |
| Painel Lojas / Metas de Vendas / Metas Vendedores / Lojas_Dados | Metas por loja/linha e ranking já existem; metas individuais por competência, códigos e apuração pendentes. |
| DRE 2026 / Orçamento 2027 / Orc_Dados / Divida_Dados / Categorias / Cad_Despesas | Referência integrada; DRE por todas competências, orçamento item/loja e reconciliação real pendentes. |
| Painel Remuneração / Rem Gerentes 2027 / Rem Parâmetros / Rem Metas / Rem Apuração / Gerente Operações / fx_RemGerentes | Pendente. Propostas A/B e contrato de operações devem preservar fontes, faixas, pesos, regras de mês fechado e autorização. |
| Estoque_Hist / Estoque_Mensal | Mensal agregado importado; fotografia por classe, linha e subgrupo de Estoque_Hist e série SKU pendentes. |
| CAP_Titulos / CAP_Pagos / sbReceber / sbEstoque / sbABC / sbCompras / fx_ClasseFornecedor / fx_VendaSubgrupo / sbVendaDia / sbVendasVendedor / sbProdutos / sbCargas / Data Sources | Fontes Supabase já existentes em parte; validar contratos, completude e calendário. |

Critério: equivalência de fórmulas e entradas, regressão com mesma fotografia, validação com dados atuais, testes de usuário e aceite. Não declarar 100% somente por presença de dashboard. Não usar dados de referência como dados reais ou aprovar compras.
