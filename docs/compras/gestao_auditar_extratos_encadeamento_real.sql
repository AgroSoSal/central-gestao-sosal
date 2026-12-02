-- Auditoria aritmética da importação SISCOM, NÃO conciliação bancária.
-- Somente arquivos ainda não auditados, com todas as linhas e saldos
-- encadeados, tolerância máxima de um centavo e hash de origem presente.
with linhas as (
 select i.id,m.linha_excel,m.data_movimento,m.credito,m.debito,m.saldo_apos_movimento,
 i.saldo_anterior+sum(coalesce(m.credito,0)-coalesce(m.debito,0)) over(partition by i.id order by m.linha_excel) saldo_calculado
 from painel.alex_extratos_importacoes i join painel.alex_extratos_movimentos m on m.importacao_id=i.id
 where not exists(select 1 from painel.sosal_extratos_auditoria_interna a where a.importacao_id=i.id)
), conferidos as (
 select i.id,i.arquivo_sha256,i.quantidade_movimentos,count(l.linha_excel) linhas,i.saldo_anterior,i.saldo_final,
 coalesce(sum(l.credito),0) creditos,coalesce(sum(l.debito),0) debitos,
 i.saldo_anterior+coalesce(sum(l.credito),0)-coalesce(sum(l.debito),0) saldo_calculado
 from painel.alex_extratos_importacoes i join linhas l on l.id=i.id
 group by i.id
 having count(l.linha_excel)=i.quantidade_movimentos and count(distinct l.linha_excel)=count(l.linha_excel)
 and count(l.saldo_apos_movimento)=count(l.linha_excel)
 and bool_and(l.data_movimento is not null and l.data_movimento between i.data_inicio and i.data_fim and coalesce(l.credito,0)>=0 and coalesce(l.debito,0)>=0)
 and max(abs(l.saldo_apos_movimento-l.saldo_calculado))<=0.01
 and abs(i.saldo_anterior+coalesce(sum(l.credito),0)-coalesce(sum(l.debito),0)-i.saldo_final)<=0.01
 and nullif(i.arquivo_sha256,'') is not null
)
insert into painel.sosal_extratos_auditoria_interna(importacao_id,arquivo_sha256,linhas_informadas,linhas_conferidas,saldo_anterior,creditos,debitos,saldo_final_arquivo,saldo_calculado,diferenca,resultado,verificado_em)
select id,arquivo_sha256,quantidade_movimentos,linhas,saldo_anterior,creditos,debitos,saldo_final,saldo_calculado,saldo_calculado-saldo_final,'CONFERE',now()
from conferidos on conflict(importacao_id) do nothing;