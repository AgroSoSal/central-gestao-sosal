# Cadastro Master na Central Só Sal

- Página restrita a `erp.admin_usuarios_ativo()`; esse controle também é obrigatório nas três operações no banco. Um Master criado não herda o poder exclusivo de cadastrar outros administradores.
- Conta nova usa o convite já existente com perfil comum. O titular compartilha o código privadamente. Após a confirmação do e-mail e a conclusão da ativação, o titular revê o destinatário e libera explicitamente o perfil Master.
- Conta corporativa já ativa pode ser preparada sem convite novo. O fluxo não converte compradores nem altera o titular.
- Toda preparação, concessão, revogação e cancelamento é registrada. Revogação restaura o perfil anterior; não apaga a conta.
- Implantar primeiro a migração aditiva e depois a aplicação. Não altera permissões existentes durante a migração. Nenhum convite é disparado automaticamente por esta tela.
- Verificar o titular e a ativação com conta de teste fora da produção. Em produção, validar a tela sem conceder privilégio até confirmar a identidade do destinatário.
