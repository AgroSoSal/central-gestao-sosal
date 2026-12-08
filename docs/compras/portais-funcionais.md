# Portais funcionais de compras — etapa 1 (prévia Master)

Objetivo: separar a experiência operacional do motor de planejamento. Não é uma migração de permissões e não altera as regras da OTB.

## Navegação
- Comprador: painel indicativo, necessidades de compras, novo pedido, histórico web da rede (prévia), entregas pendentes somente leitura.
- Operador SISCOM: revisão/vínculo e histórico; pedido registrado não significa aprovação financeira.
- S&OP/diretoria: planejamento, análise, gestão, ações e aprovação conforme as permissões já existentes.
- Administração: premissas, entradas, parâmetros e conferências.

## Limites e requisitos para ativar perfis reais
As RPCs existentes exigem Master ativo. Nenhum comprador ou operador deve ser promovido a Master para acessar os portais. A próxima etapa deve definir escopo de filial/linha, identidade e titularidade do pedido, segregar aprovação financeira, e autorizar cada leitura/escrita no servidor e no banco. Não confiar em links ocultos, parâmetros de URL ou metadata editável. O histórico desta prévia é da rede, não "meus pedidos". Validar acesso negado por URL e chamada direta de RPC, revogação, isolamento de dados e trilha de auditoria antes de conceder acesso a funcionários.

## Homologação de cálculos (fora desta etapa)
Reutiliza o motor atual. O painel de verba 2.3.8 usa 90% na fórmula existente, embora a documentação histórica também mencione 85%; resolver a divergência com a versão de referência atual, sem ajustar a divisão nesta refatoração. Verba indicativa não é saldo aprovado; compromissos internos aparecem separados. Necessidades usam a mesma estimativa do Atendimento por vendas médias dos últimos 90 dias; a sazonalidade por SKU requer homologação. O escopo e as fórmulas não foram alterados.
