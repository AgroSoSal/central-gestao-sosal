-- Accept the extra optional order-level tax amount without changing totals.
CREATE OR REPLACE FUNCTION painel.compras_custos_informados_validos(p_itens jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE item jsonb; custos jsonb; quantidade int:=0; k text; v jsonb; n numeric;
BEGIN
 IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
  custos:=item#>'{cabecalho_web,custos_informados_centavos}';
  IF custos IS NULL THEN CONTINUE; END IF;
  quantidade:=quantidade+1;
  IF quantidade>1 OR jsonb_typeof(custos) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
  FOR k,v IN SELECT key,value FROM jsonb_each(custos) LOOP
   IF k NOT IN ('ipi','icms','st','outros','frete') OR jsonb_typeof(v) IS DISTINCT FROM 'number' THEN RETURN false; END IF;
   n:=(v::text)::numeric;
   IF n<0 OR n>99999999999 OR trunc(n)<>n THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END $function$;
