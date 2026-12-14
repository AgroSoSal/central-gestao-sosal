"""Private replay inputs from the 2.3.14 workbook. Keep stdout off public logs."""
import datetime, json, sys
from openpyxl import load_workbook
from openpyxl.utils.cell import column_index_from_string as col

wb=load_workbook(sys.argv[1],read_only=True,data_only=True)
def sheet(name,limit,width):return list(wb[name].iter_rows(max_row=limit,max_col=width,values_only=True))
otb=sheet("OTB",173,72)
p=sheet("Projeção 12M",807,17)
hist=sheet("fx_VendaSubgrupo",401,7)
buyer=sheet("Verba Comprador",16,15)
f=sheet("Fluxo de Caixa",8,2)
def get(m,x,row):return m[row-1][col(x)-1]
def val(m,x,row):
 v=get(m,x,row)
 return v if isinstance(v,(int,float)) else 0
def date(m,x,row):
 v=get(m,x,row)
 if not isinstance(v,(datetime.datetime,datetime.date)): raise ValueError(f"Data fora da referência em {x}{row}")
 return v.strftime("%Y-%m-%d")

base=date(f,"B",5);months=[date(otb,x,16) for x in "BCD"]
referenceMonths=[date(p,x,14) for x in "CDEFGHIJKLMN"]
positions=[];plans=[];groups=[];tied=[];expect_subgroup={};production=[]
line_names={"Nutrição":1,"Saúde":2,"Outros":3,"Pastagem":4}
mp_name=str(get(otb,"B",173));mp_m_stock=sum(val(otb,"I",i) for i in range(48,173) if get(otb,"C",i)=="M")
scenario=int(val(p,"Q",7))-1
if scenario not in range(3):raise ValueError("Cenário da referência inválido.")
logical_cols=[("Q","K","AR","R","S","T","U","V","W","AV","BQ"),("Z","BR","AS","AA","AB","AC","AD","AE","AF","AW","BR"),("AI","BS","AT","AJ","AK","AL","AM","AN","AO","AX","BS")]
for i in range(48,174):
 kind=get(otb,"C",i)
 if kind not in ("S","M","P","N"):continue
 name=str(get(otb,"B",i));line=line_names[get(otb,"A",i)]
 sales=val(otb,"D",i);cost=val(otb,"E",i);stock=val(otb,"I",i)
 if i==173:stock-=mp_m_stock
 positions.append({"line":line,"subgroup":name,"stockCost":stock,"cmv90d":cost,"kind":kind,"projectedSales90d":sales,"projectedCmv90d":cost,"curveASales90d":val(otb,"H",i)*sales})
 expected=[]
 for month,cc in zip(months,logical_cols):
  cmv,target,dde,opening,need,released,sale,recorded,remaining,excess,daily=cc
  term=val(otb,dde,i)
  plans.append({"grupo_subgrupo":name,"competencia":month,"dde_meta":term})
  amount=val(otb,sale,i)
  if amount:tied.append({"name":name,"month":month,"amount":amount,"reason":"Planilha","updated":base})
  expected.append({"forecastCost":val(otb,cmv,i),"targetStock":val(otb,target,i)*(1 if target=="K" else term),"forwardDailyCost":val(otb,daily,i),"openingStock":val(otb,opening,i),"need":val(otb,need,i),"released":val(otb,released,i),"recorded":val(otb,recorded,i),"freeBalance":val(otb,remaining,i),"excess":val(otb,excess,i)})
 prior=val(otb,"J",i)
 if i==173:prior-=sum(val(otb,"J",j) for j in range(48,173) if get(otb,"C",j)=="M")
 recorded=[x["recorded"] for x in expected]
 if i==173:recorded=[v-sum(val(otb,cc[7],j) for j in range(48,173) if get(otb,"C",j)=="M") for v,cc in zip(recorded,logical_cols)]
 if prior or any(recorded):groups.append({"name":name,"items":1,"pending":prior,"prior":prior,"recorded":recorded})
 expect_subgroup[name]={"kind":kind,"months":expected}
historical=[]
for i in range(6,len(hist)+1):
 name=get(hist,"B",i)
 if not isinstance(name,str) or not name.strip():continue
 prefix=name.strip()[0]
 if prefix not in "1234":continue
 historical.append({"line":int(prefix),"name":name,"sales":[val(hist,c,i) for c in "CDEG"]})
def row(row):return [val(p,c,row) for c in "CDEFGHIJKLMN"]
def block(rows):return [[val(p,c,n) for n in rows] for c in "CDEFGHIJKLMN"]
mappings={"noventa":0,"plano":100,"historico":200}
allocation={"baseDate":base,
 "previewInput":{"months":months,"referenceMonths":referenceMonths,"projectedDeliveries":block(range(83+100*scenario,87+100*scenario)),"projectedCmv":block(range(88,92)),"positions":positions,"plans":plans,"strictPlanMonths":months,"fallbackDde":{},"historicalSales":historical},
 "forecast":{"state":"simulado","authorizesPurchases":False,"warnings":[],"monthLabels":referenceMonths,"safetyFloor":val(f,"B",7),"monthlyWorst":row(806),"monthly":{k:row(159+n) for k,n in mappings.items()},"monthlyNewPurchasesByLine":{k:block([101+n,109+n,117+n,125+n]) for k,n in mappings.items()},"monthlyCmvByLine":{"noventa":block(range(88,92))}},
 "orders":{"state":"conectado","base":base,"snapshot":base,"items":len(groups),"pending":sum(g["pending"] for g in groups),"unmappedItems":0,"unmappedValue":0,"unmappedTop":[],"groups":groups,"authorizesPurchases":False},
 "tiedSales":{"state":"conectado","start":months[0],"rows":tied,"total":sum(t["amount"] for t in tied),"entries":len(tied)},
 "refs":{"paymentDays":[val(p,"O",i) for i in range(615,619)],"cashBuffer":val(otb,"B",11),"materialConsumption":val(otb,"H",12)},
 "expected":{"rows":expect_subgroup,"rawMaterial":mp_name,
 "buyerShare":val(otb,"R",24),
 "freeCash":row(613),"refunds":{"noventa":row(604),"plano":row(605),"historico":row(606)},"cashCaps":[val(p,c,652) for c in "BCD"],"dues":[row(i) for i in (630,631,632)],
 "need":[val(otb,c,22) for c in "BCD"],"released":[val(otb,c,24) for c in "BCD"],
 "buyer":[val(buyer,c,16) for c in "EIM"],"buyerLines":[[val(buyer,c,n) for n in range(12,16)] for c in "EIM"],
 "recorded":[val(otb,c,26) for c in "BCD"]}}
print(json.dumps(allocation,ensure_ascii=False,allow_nan=False));wb.close()
