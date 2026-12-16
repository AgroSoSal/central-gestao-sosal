import Image from "next/image"
import {cn} from "@/lib/utils"

const variants={
 principal:[96,110,1264,580],
 horizontal:[244,858,967,155],
 símbolo:[247,875,345,133],
} as const

/** Display windows on the original presentation sheet; no logo is redrawn. */
export function SosalGestaoLogo({variant="horizontal",className,alt="Só Sal Gestão"}:{variant?:keyof typeof variants;className?:string;alt?:string}){
 const [left,top,width,height]=variants[variant]
 return <span className={cn("relative block shrink-0 overflow-hidden bg-white",className)} style={{aspectRatio:width+"/"+height}}>
  <Image unoptimized src="/brand/sosal-gestao-identidade.webp" alt={alt} width={1448} height={1086}
   className="pointer-events-none absolute block h-auto max-w-none"
   style={{width:1448/width*100+"%",left:-left/width*100+"%",top:-top/height*100+"%"}}/>
 </span>
}
