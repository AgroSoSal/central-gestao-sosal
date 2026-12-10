# Sessão do navegador e atualização do painel gerencial

1. Padronizar os três clientes de autenticação (navegador, servidor e proxy). Usar um nome novo para não aceitar sessões persistentes antigas e remover a validade persistente das novas gravações, sem interferir na exclusão de cookies. Validar login, renovação e logout sem usar dados reais. Browsers que restauram a sessão podem restaurar cookies de sessão.
2. Na abertura do painel gerencial, manter a atualização de OTB no servidor e a agenda de pedidos consultada na hora. Quando o resultado é anterior ou ainda não está disponível, buscar automaticamente o resultado novo após a revalidação, com número limitado de tentativas e sem esconder o último resultado válido. Não alterar permissões, fórmulas, importações ou atualização das fontes externas.
3. Testar sessão, limite de tentativas, transição para dados atuais e acesso por perfil. Conferir lint, TypeScript e build antes de solicitar publicação.
