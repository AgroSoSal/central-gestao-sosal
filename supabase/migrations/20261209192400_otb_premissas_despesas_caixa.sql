-- A consulta das premissas financeiras usa os três meses fechados de caixa.
-- O índice cobre os campos lidos sem mudar a apuração nem as permissões.
set local lock_timeout = '2s';
set local statement_timeout = '25s';
create index if not exists ix_despesas_otb_caixa_data_pagto
  on painel.despesas (data_pagto)
  include (filial, nivel1, nivel2, valor)
  where regime = 'caixa' and filial in ('AN','BDS','CG','CX','PG','RIO');
