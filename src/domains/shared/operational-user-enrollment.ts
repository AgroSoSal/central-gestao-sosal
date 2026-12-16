export const OPERATIONAL_USER_ENROLLMENT_PATH="/metas-remuneracao/cadastrar-usuario"

export function canInviteOperationalUsers(state:{
 master?:unknown
 cadastro_compras_disponivel?:unknown
 solicitacao?:{status?:unknown;cargo_aprovado?:unknown}|null
}|null|undefined):boolean{
 return state?.cadastro_compras_disponivel===true&&(state.master===true||
  (state.solicitacao?.status==="aprovado"&&state.solicitacao?.cargo_aprovado==="diretoria"))
}
