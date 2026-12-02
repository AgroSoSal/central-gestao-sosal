-- Zacarini 2.3.8, SHA-256 1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d
CREATE TABLE IF NOT EXISTS painel.gestao_zacarini_238_estoque_mensal (data_base date NOT NULL, escopo text NOT NULL, linhas_origem integer NOT NULL, estoque numeric NOT NULL, consignado numeric, cmv_previsto_90d numeric, excesso numeric, parado_estimado numeric, fonte_sha256 text NOT NULL, PRIMARY KEY(data_base,escopo));
ALTER TABLE painel.gestao_zacarini_238_estoque_mensal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zacarini_238_estoque_mensal FROM PUBLIC,anon,authenticated;
INSERT INTO painel.gestao_zacarini_238_estoque_mensal(data_base,escopo,linhas_origem,estoque,consignado,cmv_previsto_90d,excesso,parado_estimado,fonte_sha256) VALUES
('2026-01-31','BDS','4','3848095',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-01-31','CG','4','4783312',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-01-31','CX','4','3300372',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-01-31','PG','4','839875',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-01-31','REDE','60','15931037','0','36182048.37','4404097.67','9464923.07','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-01-31','RIO','4','3105845',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-02-28','BDS','4','3942895',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-02-28','CG','4','4374572',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-02-28','CX','4','3255543',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-02-28','PG','4','836144',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-02-28','REDE','60','15520593','0','24759056.98','4184936.40','8924828.54','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-02-28','RIO','4','3067311',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-03-31','CG','4','4386748',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-03-31','CX','4','3364187',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-03-31','REDE','60','15326835','0','20058672.71','4711044.23','8900060.58','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-03-31','RIO','4','2756470',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-04-30','CG','4','5488202',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-04-30','REDE','60','16073010','0','19469701.57','6852506.35','10494939.35','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-05-31','CG','4','4784080',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-05-31','REDE','60','15416661','30438.83','17982375.28','6430215.76','9869486.64','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-06-30','CG','4','5794025',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-06-30','REDE','60','16927076','26052.83','18506001.40','7713358.59','11185892.22','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-07-31','BDS','4','3815637',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-07-31','CG','4','5894310',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-07-31','PG','4','924217',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-07-31','REDE','60','17529394','51171.83','21130624.58','6542369.95','10423988.27','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-07-31','RIO','4','2959870',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-08-31','AN','4','1408198',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-08-31','CG','4','6363799',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-08-31','REDE','60','18843293','375065.83','29033982.99','4944709.34','9994416.99','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','AN','4','1933779',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','BDS','4','4609122',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','CG','4','7116394',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','CX','4','4745121',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','PG','4','1586138',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','REDE','60','23334130','1886679.73','35567404.61','5848557.17','12130210.23','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-09-30','RIO','4','3300622',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-10-31','AN','4','2109195',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-10-31','CG','4','7392192',NULL,NULL,NULL,NULL,'1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('2026-10-31','REDE','60','23842050','1886679.73','33092553.05','6063825.80','12505351.88','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS painel.gestao_zacarini_238_financeiro_ref (tipo text NOT NULL CHECK(tipo IN ('orcamento_2027','dividas_2026','dre_setembro_2026','fluxo_previsto_real')),data_ref date NOT NULL,ordem integer NOT NULL,dados jsonb NOT NULL,fonte_sha256 text NOT NULL,PRIMARY KEY(tipo,data_ref,ordem));
ALTER TABLE painel.gestao_zacarini_238_financeiro_ref ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE painel.gestao_zacarini_238_financeiro_ref FROM PUBLIC,anon,authenticated;
INSERT INTO painel.gestao_zacarini_238_financeiro_ref(tipo,data_ref,ordem,dados,fonte_sha256) VALUES
('dividas_2026','2026-01-01','1','{"mes":"2026-01-01","fluxo":138970.5,"juros":-60300.9,"servico":-1186600.63,"captacoes":1325571.13,"amortizacao":-1126299.73}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-02-01','2','{"mes":"2026-02-01","fluxo":-889089.55,"juros":-67955.85,"servico":-1439089.55,"captacoes":550000,"amortizacao":-1371133.7}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-03-01','3','{"mes":"2026-03-01","fluxo":1012133.6,"juros":-55156.78,"servico":-947865.4,"captacoes":1959999,"amortizacao":-892708.62}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-04-01','4','{"mes":"2026-04-01","fluxo":-5206.96,"juros":-68685.8,"servico":-1005206.96,"captacoes":1000000,"amortizacao":-936521.16}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-05-01','5','{"mes":"2026-05-01","fluxo":1230535.21,"juros":-67091.23,"servico":-483049.2,"captacoes":1713584.41,"amortizacao":-415957.97}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-06-01','6','{"mes":"2026-06-01","fluxo":1483354.15,"juros":-50085.69,"servico":-375986.58,"captacoes":1859340.73,"amortizacao":-325900.89}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-07-01','7','{"mes":"2026-07-01","fluxo":-459005,"juros":-109428.81,"servico":-459005,"captacoes":0,"amortizacao":-349576.19}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-08-01','8','{"mes":"2026-08-01","fluxo":-482431.36,"juros":-70019.31,"servico":-482431.36,"captacoes":0,"amortizacao":-412412.05}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-09-01','9','{"mes":"2026-09-01","fluxo":-464864.67,"juros":-67933.47,"servico":-464864.67,"captacoes":0,"amortizacao":-396931.2}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-10-01','10','{"mes":"2026-10-01","fluxo":554650.05,"juros":-64543.86,"servico":-445349.95,"captacoes":1000000,"amortizacao":-380806.09}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-11-01','11','{"mes":"2026-11-01","fluxo":-477781.41,"juros":-82036.06,"servico":-477781.41,"captacoes":0,"amortizacao":-395745.35}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dividas_2026','2026-12-01','12','{"mes":"2026-12-01","fluxo":-472876.83,"juros":-75945.63,"servico":-472876.83,"captacoes":0,"amortizacao":-396931.2}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','1','{"desvio":-140157,"rubrica":"Receita bruta","projetado":10521000,"realizado":10380843,"ano_projetado":108700000,"acum_projetado":77564000,"acum_realizado":64620990,"ano_replanejado":94200190}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','2','{"desvio":-112843,"rubrica":"(-) Impostos sobre vendas","projetado":-114377,"realizado":-227220,"ano_projetado":-1181568,"acum_projetado":-843128,"acum_realizado":-1478066,"ano_replanejado":-2238004}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','3','{"desvio":-253000,"rubrica":"Receita líquida","projetado":10406623,"realizado":10153623,"ano_projetado":107518432,"acum_projetado":76720872,"acum_realizado":63142924,"ano_replanejado":91962186}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','4','{"desvio":-650936,"rubrica":"(-) CMV","projetado":-6942672,"realizado":-7593608,"ano_projetado":-71608816,"acum_projetado":-51062989,"acum_realizado":-45868709,"ano_replanejado":-65387245}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','5','{"desvio":-903936,"rubrica":"Lucro bruto","projetado":3463951,"realizado":2560015,"ano_projetado":35909616,"acum_projetado":25657883,"acum_realizado":17274215,"ano_replanejado":26574941}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','6','{"desvio":122618,"rubrica":"(-) Logística","projetado":-308748,"realizado":-186130,"ano_projetado":-3247438,"acum_projetado":-2333778,"acum_realizado":-1879531,"ano_replanejado":-2886770}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','7','{"desvio":-77848,"rubrica":"(-) Pessoal","projetado":-793319,"realizado":-871167,"ano_projetado":-10475642,"acum_projetado":-7367979,"acum_realizado":-6805788,"ano_replanejado":-9725998}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','8','{"desvio":-92881,"rubrica":"(-) Administrativo","projetado":-156548,"realizado":-249429,"ano_projetado":-1895767,"acum_projetado":-1426143,"acum_realizado":-1678594,"ano_replanejado":-2235958}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','9','{"desvio":-3687,"rubrica":"(-) Industrial","projetado":-35071,"realizado":-38758,"ano_projetado":-365997,"acum_projetado":-262310,"acum_realizado":-139570,"ano_replanejado":-166711}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','10','{"desvio":6363,"rubrica":"(-) Taxas","projetado":-22774,"realizado":-16411,"ano_projetado":-243416,"acum_projetado":-175820,"acum_realizado":-93703,"ano_replanejado":-121624}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','11','{"desvio":-68288,"rubrica":"(-) Marketing (líquido de VPC)","projetado":44833,"realizado":-23455,"ano_projetado":537996,"acum_projetado":403497,"acum_realizado":-223748,"ano_replanejado":-336833}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','12','{"desvio":-113723,"rubrica":"Total de despesas","projetado":-1271627,"realizado":-1385350,"ano_projetado":-15690264,"acum_projetado":-11162533,"acum_realizado":-10820934,"ano_replanejado":-15473894}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','13','{"desvio":-1017659,"rubrica":"EBITDA (resultado operacional)","projetado":2192324,"realizado":1174665,"ano_projetado":20219352,"acum_projetado":14495350,"acum_realizado":6453281,"ano_replanejado":11101047}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','14','{"desvio":-26653,"rubrica":"(-) Despesas financeiras","projetado":-102730,"realizado":-129383,"ano_projetado":-1108272,"acum_projetado":-822676,"acum_realizado":-942277,"ano_replanejado":-1283298}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','15','{"desvio":0,"rubrica":"(-) Outros tributos (IRPJ/CSLL)","projetado":0,"realizado":0,"ano_projetado":0,"acum_projetado":0,"acum_realizado":-22105,"ano_replanejado":-28492}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','16','{"desvio":-1044312,"rubrica":"Lucro líquido","projetado":2089594,"realizado":1045282,"ano_projetado":19111080,"acum_projetado":13672674,"acum_realizado":5488899,"ano_replanejado":9789257}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','17','{"desvio":-75268,"rubrica":"(-) Investimentos","projetado":-273666,"realizado":-348934,"ano_projetado":-3178992,"acum_projetado":-2362994,"acum_realizado":-2618119,"ano_replanejado":-3179006}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('dre_setembro_2026','2026-09-01','18','{"desvio":-1119580,"rubrica":"Resultado após investimentos","projetado":1815928,"realizado":696348,"ano_projetado":15932088,"acum_projetado":11309680,"acum_realizado":2870780,"ano_replanejado":6610251}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('fluxo_previsto_real','2026-10-23','1','{"fim":"2026-10-29","inicio":"2026-10-23","desvio_saidas":-0.4042136119950172,"saldo_inicial":785000,"saldo_bancario":1562004.18,"saldo_previsto":-1527415.9,"desvio_entradas":0.7506609184664317,"saidas_previstas":4158906.9,"saidas_realizadas":2477820.12,"entradas_previstas":1846491,"entradas_realizadas":3232579.63}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('fluxo_previsto_real','2026-10-30','2','{"fim":"2026-11-05","inicio":"2026-10-30","desvio_saidas":-0.09389242876875788,"saldo_inicial":758000,"saldo_bancario":1599128.44,"saldo_previsto":1708631.41,"desvio_entradas":-0.05968935534464804,"saidas_previstas":2453608.06,"saidas_realizadas":2223232.84,"entradas_previstas":3404239.48,"entradas_realizadas":3201042.62}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('fluxo_previsto_real','2026-11-07','3','{"fim":"2026-11-13","inicio":"2026-11-07","desvio_saidas":0.13942753904535748,"saldo_inicial":1557840.17,"saldo_bancario":2632729.22,"saldo_previsto":1049783.45,"desvio_entradas":1.2549208894420187,"saidas_previstas":1943829.69,"saidas_realizadas":2214853.08,"entradas_previstas":1435772.96,"entradas_realizadas":3237554.44}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('fluxo_previsto_real','2026-11-14','4','{"fim":"2026-11-20","inicio":"2026-11-14","desvio_saidas":-0.018225579189856584,"saldo_inicial":2632729.22,"saldo_bancario":1543785.3,"saldo_previsto":1561218.5,"desvio_entradas":-0.03633871093011922,"saidas_previstas":3112135.39,"saidas_realizadas":3055414.92,"entradas_previstas":2040624.67,"entradas_realizadas":1966471}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('fluxo_previsto_real','2026-11-18','5','{"fim":"2026-11-24","inicio":"2026-11-18","desvio_saidas":null,"saldo_inicial":2183170.55,"saldo_bancario":null,"saldo_previsto":762486.04,"desvio_entradas":null,"saidas_previstas":2887696.73,"saidas_realizadas":null,"entradas_previstas":1467012.22,"entradas_realizadas":null}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-01-01','1','{"cmv":-7831572,"mes":"2027-01-01","lucro":664335,"taxas":-33654,"ebitda":835716,"pessoal":-1148613,"receita":10915200,"despesas":-1998352,"impostos":-249560,"logistica":-425184,"marketing":-40059,"resultado":210499,"industrial":-12321,"financeiras":-168712,"lucro_bruto":2834068,"investimentos":-453836,"administrativo":-338521,"outros_tributos":-2669,"receita_liquida":10665640}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-02-01','2','{"cmv":-7795112,"mes":"2027-02-01","lucro":811124,"taxas":-33512,"ebitda":982523,"pessoal":-1148613,"receita":10831500,"despesas":-1806138,"impostos":-247727,"logistica":-289149,"marketing":-40059,"resultado":357288,"industrial":-13833,"financeiras":-168139,"lucro_bruto":2788661,"investimentos":-453836,"administrativo":-280972,"outros_tributos":-3260,"receita_liquida":10583773}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-03-01','3','{"cmv":-8219127,"mes":"2027-03-01","lucro":985298,"taxas":-34601,"ebitda":1161776,"pessoal":-1148613,"receita":11471400,"despesas":-1828184,"impostos":-262313,"logistica":-305975,"marketing":-40059,"resultado":531462,"industrial":-17936,"financeiras":-172517,"lucro_bruto":2989960,"investimentos":-453836,"administrativo":-281000,"outros_tributos":-3961,"receita_liquida":11209087}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-04-01','4','{"cmv":-8216463,"mes":"2027-04-01","lucro":1014637,"taxas":-34651,"ebitda":1191437,"pessoal":-1148613,"receita":11501100,"despesas":-1830166,"impostos":-263034,"logistica":-306805,"marketing":-40059,"resultado":560801,"industrial":-19036,"financeiras":-172720,"lucro_bruto":3021603,"investimentos":-453836,"administrativo":-281002,"outros_tributos":-4080,"receita_liquida":11238066}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-05-01','5','{"cmv":-8478464,"mes":"2027-05-01","lucro":1034159,"taxas":-35163,"ebitda":1213093,"pessoal":-1148613,"receita":11801700,"despesas":-1840269,"impostos":-269874,"logistica":-314697,"marketing":-40059,"resultado":580323,"industrial":-20722,"financeiras":-174776,"lucro_bruto":3053362,"investimentos":-453836,"administrativo":-281015,"outros_tributos":-4158,"receita_liquida":11531826}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-06-01','6','{"cmv":-9681898,"mes":"2027-06-01","lucro":1512377,"taxas":-38208,"ebitda":1705477,"pessoal":-1148613,"receita":13590900,"despesas":-1892673,"impostos":-310852,"logistica":-361965,"marketing":-40059,"resultado":1058541,"industrial":-22733,"financeiras":-187016,"lucro_bruto":3598150,"investimentos":-453836,"administrativo":-281095,"outros_tributos":-6084,"receita_liquida":13280048}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-07-01','7','{"cmv":-9048963,"mes":"2027-07-01","lucro":1406445,"taxas":-36877,"ebitda":1593768,"pessoal":-1148613,"receita":12808800,"despesas":-1873201,"impostos":-292868,"logistica":-341219,"marketing":-40059,"resultado":952609,"industrial":-25373,"financeiras":-181666,"lucro_bruto":3466969,"investimentos":-453836,"administrativo":-281060,"outros_tributos":-5657,"receita_liquida":12515932}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-08-01','8','{"cmv":-9394142,"mes":"2027-08-01","lucro":1426409,"taxas":-37539,"ebitda":1616473,"pessoal":-1148613,"receita":13197600,"despesas":-1885115,"impostos":-301870,"logistica":-351603,"marketing":-40059,"resultado":972573,"industrial":-26223,"financeiras":-184326,"lucro_bruto":3501588,"investimentos":-453836,"administrativo":-281078,"outros_tributos":-5738,"receita_liquida":12895730}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-09-01','9','{"cmv":-8752131,"mes":"2027-09-01","lucro":1260603,"taxas":-36076,"ebitda":1444119,"pessoal":-1148613,"receita":12338100,"despesas":-1859552,"impostos":-282298,"logistica":-329025,"marketing":-40059,"resultado":806767,"industrial":-24739,"financeiras":-178446,"lucro_bruto":3303671,"investimentos":-453836,"administrativo":-281040,"outros_tributos":-5070,"receita_liquida":12055802}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-10-01','10','{"cmv":-8986585,"mes":"2027-10-01","lucro":1340505,"taxas":-36638,"ebitda":1526603,"pessoal":-1148613,"receita":12668400,"despesas":-1865353,"impostos":-289859,"logistica":-337747,"marketing":-40059,"resultado":886669,"industrial":-21242,"financeiras":-180706,"lucro_bruto":3391956,"investimentos":-453836,"administrativo":-281054,"outros_tributos":-5392,"receita_liquida":12378541}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-11-01','11','{"cmv":-9534787,"mes":"2027-11-01","lucro":934929,"taxas":-37769,"ebitda":1123937,"pessoal":-1634671,"receita":13332600,"despesas":-2368812,"impostos":-305064,"logistica":-355287,"marketing":-40059,"resultado":481093,"industrial":-19942,"financeiras":-185249,"lucro_bruto":3492749,"investimentos":-453836,"administrativo":-281084,"outros_tributos":-3759,"receita_liquida":13027536}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d'),
('orcamento_2027','2027-12-01','12','{"cmv":-9208344,"mes":"2027-12-01","lucro":914213,"taxas":-37138,"ebitda":1100601,"pessoal":-1634671,"receita":12961800,"despesas":-2356280,"impostos":-296575,"logistica":-345495,"marketing":-40059,"resultado":460377,"industrial":-17849,"financeiras":-182713,"lucro_bruto":3456881,"investimentos":-453836,"administrativo":-281068,"outros_tributos":-3675,"receita_liquida":12665225}','1661b0402d288f8f9e67831717bb178a6f171c7c0ea51c62e02cd520e722c86d') ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.fn_gestao_abc_zacarini_238(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(curva text, skus bigint, venda_prevista numeric, margem_prevista numeric, estoque_custo numeric, dde_previsto numeric, excesso numeric, rupturas bigint, sem_giro bigint, data_abc date, custos_pendentes bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE loja_escolhida text;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 loja_escolhida:=CASE p_filial WHEN 'BDS' THEN 'Bandeirantes' WHEN 'CG' THEN 'Campo Grande' WHEN 'RIO' THEN 'Rio Verde' WHEN 'CX' THEN 'Coxim' WHEN 'PG' THEN 'Pedro Gomes' WHEN 'AN' THEN 'Anastácio' END;
 RETURN QUERY WITH fonte AS (
 SELECT a.* FROM painel.mv_abc_janelas a WHERE a.loja IN ('Bandeirantes','Campo Grande','Rio Verde','Pedro Gomes','Coxim','Anastácio')
 ), comparaveis AS (
 SELECT f.produto_cod,sum(f.qtde_90d)/nullif(sum(f.qtde_base_aa),0) crescimento FROM fonte f WHERE f.loja IN ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde') AND (p_filial IS NULL OR p_filial IN ('CX','AN') OR f.loja=loja_escolhida) GROUP BY f.produto_cod
 ), grupos AS (
 SELECT f.grupo_subgrupo,sum(f.qtde_90d)/nullif(sum(f.qtde_base_aa),0) crescimento FROM fonte f WHERE f.loja IN ('Bandeirantes','Campo Grande','Pedro Gomes','Rio Verde') AND (p_filial IS NULL OR p_filial IN ('CX','AN') OR f.loja=loja_escolhida) GROUP BY f.grupo_subgrupo
 ), vendas AS (
 SELECT f.produto_cod,max(f.grupo_subgrupo) grupo,sum(f.qtde_90d) d,sum(f.venda_90d) e,sum(f.custo_90d) custo,sum(f.qtde_prox_aa) FILTER(WHERE f.loja<>'Anastácio') h,sum(f.qtde_90d) FILTER(WHERE f.loja='Anastácio') i,sum(f.qtde_prox_aa) qp,sum(f.venda_prox_aa) vp,sum(f.custo_prox_aa) cp,max(f.data_fim) fim FROM fonte f WHERE p_filial IS NULL OR f.loja=loja_escolhida GROUP BY f.produto_cod
 ), estoque AS (
 SELECT e.produto_cod,sum(e.qtde) q,sum(e.valor) r FROM painel.estoque e WHERE p_filial IS NULL OR e.filial=p_filial GROUP BY e.produto_cod
 ), custos AS (
 SELECT c.dimensao codigo,max(c.valor) custo_extra FROM public.compras_dashboard_config_237 c WHERE c.grupo='producao_referencia' AND c.codigo='producao_custo_extra_un_'||c.dimensao AND c.competencia IS NULL AND c.versao='2.3.7' AND c.situacao IN ('referencia','homologado') AND c.origem_aba='Produção Própria' AND c.valor>=0 GROUP BY c.dimensao
 ), universo AS (
 SELECT produto_cod FROM fonte UNION SELECT produto_cod FROM painel.estoque
 ), base AS (
 SELECT u.produto_cod,coalesce(p.grupo_subgrupo,v.grupo) grupo,coalesce(v.d,0) d,coalesce(v.e,0) e,coalesce(v.custo,0) custo,coalesce(v.h,0) h,coalesce(v.i,0) i,v.qp,v.vp,v.cp,coalesce(s.q,0) q,coalesce(s.r,0) r,coalesce(c.custo_extra,0) extra,CASE WHEN p.descricao ILIKE '%SO SAL%' AND coalesce(p.grupo_subgrupo,v.grupo) LIKE '1.%' AND c.codigo IS NULL THEN 1 ELSE 0 END pendente,greatest(0,least(4,coalesce(k.crescimento,g.crescimento,1))) m
 FROM universo u LEFT JOIN vendas v USING(produto_cod) LEFT JOIN estoque s USING(produto_cod) LEFT JOIN painel.produtos p USING(produto_cod) LEFT JOIN comparaveis k USING(produto_cod) LEFT JOIN grupos g ON g.grupo_subgrupo=coalesce(p.grupo_subgrupo,v.grupo) LEFT JOIN custos c ON c.codigo=u.produto_cod
 ), previsto AS (
 SELECT b.*,b.m*b.h+b.i n FROM base b
 ), calc AS (
 SELECT v.*,v.n*CASE WHEN v.d>0 THEN v.e/v.d ELSE coalesce(v.vp/nullif(v.qp,0),0) END venda,
 v.n*(CASE WHEN v.d>0 THEN (v.e-v.custo)/v.d ELSE coalesce((v.vp-v.cp)/nullif(v.qp,0),0) END-v.extra) margem
 FROM previsto v
 ), acum AS (
 SELECT c.*,sum(CASE WHEN c.margem>0 AND c.grupo IS DISTINCT FROM '1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN c.margem ELSE 0 END) OVER(ORDER BY c.margem DESC RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) acumulado,
 sum(CASE WHEN c.margem>0 AND c.grupo IS DISTINCT FROM '1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN c.margem ELSE 0 END) OVER() total
 FROM calc c
 ), classificado AS (
 SELECT a.*,CASE WHEN a.grupo='1.LINHA NUTRIÇÃO / MATERIA PRIMA' THEN 'MP' WHEN a.margem<=0 OR a.total<=0 THEN 'C' WHEN a.acumulado/a.total<=0.8 THEN 'A' WHEN a.acumulado/a.total<=0.95 THEN 'B' ELSE 'C' END classe FROM acum a
 )
 SELECT c.classe,count(*),sum(c.venda),sum(c.margem),sum(c.r),CASE WHEN sum(c.venda-c.margem)>0 THEN sum(c.r)*90/sum(c.venda-c.margem) END,
 CASE WHEN c.classe='MP' THEN NULL ELSE coalesce(sum(c.r) FILTER(WHERE c.n>0 AND c.q*90/c.n>60),0) END,
 CASE WHEN c.classe='MP' THEN NULL ELSE count(*) FILTER(WHERE c.q<=0 AND c.n>0) END,
 CASE WHEN c.classe='MP' THEN NULL ELSE count(*) FILTER(WHERE c.q>0 AND c.n<=0) END,
 (SELECT min(f.data_fim) FROM fonte f),sum(c.pendente)::bigint FROM classificado c GROUP BY c.classe ORDER BY c.classe;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_abc_zacarini_238(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_abc_zacarini_238(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_zacarini_238_estoque_mensal(p_filial text DEFAULT NULL::text)
 RETURNS TABLE(data_base date, escopo text, estoque numeric, consignado numeric, cmv_previsto_90d numeric, dde_previsto numeric, excesso numeric, parado_estimado numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 IF p_filial IS NOT NULL AND p_filial NOT IN ('BDS','CG','RIO','CX','PG','AN') THEN RAISE EXCEPTION 'Filial invalida' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT e.data_base,e.escopo,e.estoque,e.consignado,e.cmv_previsto_90d,CASE WHEN e.cmv_previsto_90d>0 THEN e.estoque*90/e.cmv_previsto_90d END,e.excesso,e.parado_estimado FROM painel.gestao_zacarini_238_estoque_mensal e WHERE e.escopo=coalesce(p_filial,'REDE') ORDER BY e.data_base;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_zacarini_238_estoque_mensal(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_zacarini_238_estoque_mensal(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_gestao_zacarini_238_financeiro_ref()
 RETURNS TABLE(tipo text, data_ref date, ordem integer, dados jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.role='master' AND p.ativo) THEN RAISE EXCEPTION 'Acesso restrito ao Master ativo' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT r.tipo,r.data_ref,r.ordem,r.dados FROM painel.gestao_zacarini_238_financeiro_ref r ORDER BY r.tipo,r.data_ref,r.ordem;
END $function$;
REVOKE ALL ON FUNCTION public.fn_gestao_zacarini_238_financeiro_ref() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_gestao_zacarini_238_financeiro_ref() TO authenticated;
