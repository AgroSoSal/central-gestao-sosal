-- Second, explicit authorization for a verified corporate account.
-- The ordinary invitation can only create a low-privilege account ('outro').
BEGIN;
CREATE TABLE erp.master_cadastros (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL,
 nome text NOT NULL,
 usuario_id uuid,
 role_anterior text CHECK (role_anterior IN ('gerente','operador','consulta')),
 criado_por uuid NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now(),
 decidido_em timestamptz,
 convite_proprio boolean NOT NULL,
 estado text NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente','liberado','cancelado','revogado'))
);
CREATE UNIQUE INDEX master_cadastro_email_aberto ON erp.master_cadastros(email) WHERE estado IN ('pendente','liberado');
CREATE UNIQUE INDEX master_cadastro_usuario_liberado ON erp.master_cadastros(usuario_id) WHERE estado='liberado';
CREATE TABLE erp.master_acesso_eventos (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 cadastro_id uuid NOT NULL REFERENCES erp.master_cadastros(id),
 autor_id uuid NOT NULL,
 usuario_id uuid,
 acao text NOT NULL CHECK (acao IN ('preparar','liberar','cancelar','revogar')),
 ocorrido_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE erp.master_cadastros ENABLE ROW LEVEL SECURITY;
ALTER TABLE erp.master_acesso_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON erp.master_cadastros,erp.master_acesso_eventos FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.erp_master_preparar(p_email text,p_nome text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET statement_timeout='5s' SET lock_timeout='2s' AS $$
DECLARE e text:=lower(btrim(p_email)); n text:=btrim(p_nome); u uuid; novo uuid; convite jsonb;
BEGIN
 IF erp.admin_usuarios_ativo() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF e IS NULL OR length(e)>254 OR e !~ '^[^@[:space:]]+@agrososal[.]com[.]br$' OR n IS NULL OR length(n) NOT BETWEEN 2 AND 120
 THEN RAISE EXCEPTION 'Confira o nome e o e-mail corporativo' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(e,481));
 SELECT id INTO u FROM auth.users WHERE lower(email)=e;
 IF u=auth.uid() OR EXISTS(SELECT 1 FROM public.profiles WHERE id=u AND role='master')
  OR EXISTS(SELECT 1 FROM erp.cadastros_autorizados WHERE (email=e OR usuario_id=u) AND area='compras')
 THEN RAISE EXCEPTION 'Conta administrativa ou vinculada a Compras' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM erp.master_cadastros WHERE email=e AND estado IN ('pendente','liberado'))
 THEN RAISE EXCEPTION 'Cadastro Master já aberto para este e-mail' USING ERRCODE='23505'; END IF;
 IF u IS NULL THEN
  convite:=public.erp_cadastro_criar(e,n,'outro',NULL,NULL);
 END IF;
 INSERT INTO erp.master_cadastros(email,nome,usuario_id,criado_por,convite_proprio)
 VALUES(e,n,u,auth.uid(),convite IS NOT NULL) RETURNING id INTO novo;
 INSERT INTO erp.master_acesso_eventos(cadastro_id,autor_id,usuario_id,acao) VALUES(novo,auth.uid(),u,'preparar');
 RETURN jsonb_build_object('id',novo,'email',e,'codigo',convite->>'codigo','expira_em',convite->>'expira_em');
END $$;

CREATE FUNCTION public.erp_master_listar()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET statement_timeout='5s' AS $$
DECLARE resultado jsonb;
BEGIN
 IF erp.admin_usuarios_ativo() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.criado_em DESC),'[]'::jsonb) INTO resultado FROM (
  SELECT a.id,a.email,a.nome,a.estado,a.criado_em,a.decidido_em,
   CASE WHEN a.estado='pendente' THEN c.expira_em ELSE NULL END expira_em,
   coalesce(a.estado='pendente' AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now())
    AND p.ativo AND p.role IN('gerente','operador','consulta') AND u.id<>auth.uid()
    AND (a.usuario_id IS NULL OR a.usuario_id=u.id)
    AND NOT EXISTS(SELECT 1 FROM erp.cadastros_autorizados b WHERE (b.email=a.email OR b.usuario_id=u.id) AND (b.area='compras' OR b.status='revogado'))
    AND (NOT a.convite_proprio OR (c.usuario_id=u.id AND c.status='ativado' AND c.area IS NULL)),false) pronto
  FROM erp.master_cadastros a
  LEFT JOIN auth.users u ON lower(u.email)=a.email
  LEFT JOIN public.profiles p ON p.id=u.id AND lower(p.email)=a.email
  LEFT JOIN erp.cadastros_autorizados c ON c.email=a.email
  ORDER BY a.criado_em DESC LIMIT 100
 ) r;
 RETURN resultado;
END $$;

CREATE FUNCTION public.erp_master_decidir(p_id uuid,p_acao text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET statement_timeout='5s' SET lock_timeout='2s' AS $$
DECLARE a erp.master_cadastros%ROWTYPE; e text; u uuid; anterior text;
BEGIN
 IF erp.admin_usuarios_ativo() IS NOT TRUE THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_acao IS NULL OR p_acao NOT IN ('liberar','cancelar','revogar') THEN RAISE EXCEPTION 'Ação inválida' USING ERRCODE='22023'; END IF;
 SELECT email INTO e FROM erp.master_cadastros WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cadastro não localizado' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(e,481));
 SELECT * INTO a FROM erp.master_cadastros WHERE id=p_id FOR UPDATE;
 u:=a.usuario_id;
 IF p_acao='liberar' AND a.estado='pendente' THEN
  SELECT x.id INTO u FROM auth.users x WHERE lower(x.email)=a.email AND x.email_confirmed_at IS NOT NULL
   AND (x.banned_until IS NULL OR x.banned_until<=now()) FOR UPDATE;
  IF u IS NULL OR u=auth.uid() OR (a.usuario_id IS NOT NULL AND a.usuario_id<>u)
   OR EXISTS(SELECT 1 FROM erp.cadastros_autorizados WHERE (email=a.email OR usuario_id=u) AND (area='compras' OR status='revogado'))
   OR (a.convite_proprio AND NOT EXISTS(SELECT 1 FROM erp.cadastros_autorizados WHERE email=a.email AND usuario_id=u AND area IS NULL AND status='ativado'))
  THEN RAISE EXCEPTION 'A conta precisa estar ativada e com o e-mail confirmado' USING ERRCODE='22023'; END IF;
  SELECT role INTO anterior FROM public.profiles WHERE id=u AND lower(email)=a.email AND ativo
   AND role IN ('gerente','operador','consulta') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Perfil ativo elegível não encontrado' USING ERRCODE='22023'; END IF;
  UPDATE public.profiles SET role='master',atualizado_em=now() WHERE id=u;
  UPDATE erp.master_cadastros SET usuario_id=u,role_anterior=anterior,estado='liberado',decidido_em=now() WHERE id=p_id;
 ELSIF p_acao='cancelar' AND a.estado='pendente' THEN
  IF a.convite_proprio AND EXISTS(SELECT 1 FROM erp.cadastros_autorizados WHERE email=a.email AND area IS NULL AND cargo='outro' AND status IN ('pendente','confirmacao'))
  THEN PERFORM public.erp_cadastro_cancelar(a.email); END IF;
  UPDATE erp.master_cadastros SET estado='cancelado',decidido_em=now() WHERE id=p_id;
 ELSIF p_acao='revogar' AND a.estado='liberado' AND u<>auth.uid() AND a.role_anterior IS NOT NULL THEN
  UPDATE public.profiles SET role=a.role_anterior,atualizado_em=now() WHERE id=u AND role='master';
  IF NOT FOUND THEN RAISE EXCEPTION 'O perfil já foi alterado; confira com a administração' USING ERRCODE='22023'; END IF;
  UPDATE erp.master_cadastros SET estado='revogado',decidido_em=now() WHERE id=p_id;
 ELSE
  RAISE EXCEPTION 'O estado do cadastro mudou; atualize a página' USING ERRCODE='22023';
 END IF;
 INSERT INTO erp.master_acesso_eventos(cadastro_id,autor_id,usuario_id,acao) VALUES(p_id,auth.uid(),u,p_acao);
END $$;
REVOKE ALL ON FUNCTION public.erp_master_preparar(text,text),public.erp_master_listar(),public.erp_master_decidir(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.erp_master_preparar(text,text),public.erp_master_listar(),public.erp_master_decidir(uuid,text) TO authenticated;
COMMIT;
