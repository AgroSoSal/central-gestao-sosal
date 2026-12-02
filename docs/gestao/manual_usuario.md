# Manual de utilização — Central de Gestão Só Sal
Versão de homologação | 30/11/2026

## Acesso e navegação
Acesse o endereço de teste divulgado pelo administrador. Use seu e-mail corporativo cadastrado e sua senha. As operações e consultas exigem perfil Master ativo. Não compartilhe senhas ou chaves. Use Sair ao terminar. Na tela inicial, escolha Compras ou um dos sete dashboards; o menu gerencial permite navegar entre eles.

## Filtros e indicadores
Selecione competência e filial e clique em Aplicar filtros. Rede significa consolidado das seis lojas operacionais. Posição atual, extratos e alertas de rede não são históricos da competência. Dados indisponíveis aparecem como —. Cada seção informa a origem e limitações. Exportar CSV gera a tabela exibida, incluindo fonte e ressalva. Abra no Excel com separador ponto e vírgula e UTF-8. Não use exportações como autorização financeira.

## Compras — fluxo diário
1. Pedidos: filtre fornecedor, filial e período; confira quantidades, valor, entrada de NF e saldo pendente. Se conciliação indisponível, não presuma recebimento zero.
2. Gerenciar: revise os itens pendentes, registre decisões e justificativas. Classifique itens sem grupo e confirme condições no SISCOM. A decisão interna não cancela/emite automaticamente no SISCOM.
3. Follow-up: acompanhe aprovados pendentes, registre previsão de entrega, contato e retorno do fornecedor. Confirme com fornecedor, não invente datas.
4. Recebimentos: compare pedidos e notas de entrada. Revise divergências antes de concluir.
5. Novo pedido (rascunho): na tela Compras, clique no botão destacado. A filial selecionada é preservada. Busque produtos, informe fornecedor, quantidades, custos e parcelas, confira a simulação e salve no Supabase. Consulte os últimos rascunhos mesmo sem buscar produtos. Atendimento permite comparar propostas; despesas ficam em fluxo separado. Não trate rascunho como pedido aprovado; a emissão oficial no SISCOM depende de homologação financeira.
6. OTB/Fluxo de Caixa: consulte fontes, pendências e simulações. Cadastre premissas reais autorizadas na tela de premissas e elabore a Projeção 12M. A verba oficial fica bloqueada enquanto caixa, premissas, pior cenário, MP, DDE, pedidos e alçada não forem homologados.
7. Produção própria: valide pesos e custos por SKU. Liquidação e cobertura: revise excesso, DDE e planos de ação. Transferências e emissão SISCOM continuam externas.

## Dashboards
- Financeiro: carteira em aberto/vencida, despesas por competência e caixa (não somar), agenda contratada e extratos informativos; posição não conciliada não representa caixa oficial.
- Comercial: vendido, saída e margem, comparação anual, ranking e metas de referência por filial/linha. Não some vendido com saída.
- Estoque: custo atual, DDE, ABC por venda 90d (80/95 provisório), excesso/sem giro, candidatos a ruptura e fora de linha. Confirmar saldo físico, cadastro e histórico. Histórico diário disponível a partir de 30/11/2026, sem retroação.
- Comissões: regimes faturamento e recebimento separados; filtro filial normalizado; conferência oficial de faturamento quando houver referência cadastrada. Divergências impedem aceite.
- Inadimplência: carteira atual e safra por mês de vencimento, faixas de recuperação e qualidade da base. Faixa imatura fica vazia; histórico provisório até aceite.
- S&OP: metas, cobertura e previsão indicativa ABC/Zacarini de 90d; não aprova compras.
- Diretoria: desempenho, estoque, financeiro, comissões, qualidade da carteira e alertas de governança. Consultar alertas antes de decisões.

## Administração e suporte
Carga operacional vem do Supabase, alimentado pelas integrações SISCOM/RPA. Se fonte indisponível, informe módulo, período, filial, mensagem e horário ao administrador; não envie senha. O snapshot diário de estoque roda 05h10 local quando todas as fontes estão válidas. A publicação oficial depende de homologação e regularização da hospedagem.

## Aceite de entrega
Testar login Master, negar usuário sem perfil, percorrer rotas, filtros, exportações, comparar totais SISCOM, executar os fluxos de Compras com registros autorizados e registrar evidências. A versão de homologação não significa aprovação financeira ou contábil.
