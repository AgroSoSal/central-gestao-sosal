-- Atende data/visão e cobre as colunas lidas pela posição de estoque e CMV 90d.
-- Não muda a consulta, os dados, a política de acesso nem a visibilidade da tabela.
-- A compilação deve abortar se houver escritor segurando bloqueio ou se exceder o prazo.
set local lock_timeout = '1500ms';
set local statement_timeout = '12s';

create index ix_vendas_otb_saida_data_cmv
  on painel.vendas (data)
  include (produto_cod, custo_medio)
  where visao = 'saida';
