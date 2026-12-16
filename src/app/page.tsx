import Image from "next/image"
import Link from "next/link"
import {ShoppingCart} from "lucide-react"
import {PURCHASE_ENTRY} from "@/domains/compras/domain/purchase-portals"

const art="/brand/sosal-missao-visao-valores"
const values=[
 ["Respeito","Pessoas em primeiro lugar, com ética e união."],
 ["Resultado","Compromisso com a eficiência e a sustentabilidade."],
 ["Tradição","Legado e princípios que sustentam nossa evolução."],
 ["Satisfação do cliente","Excelência e atenção à experiência do cliente."],
] as const

export default function Home(){
 return (
  <article className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col justify-end lg:justify-start" aria-labelledby="inicio-institucional">
   <h1 id="inicio-institucional" className="sr-only">Missão, Visão e Valores</h1>
   <picture className="central-home-art absolute inset-0 -z-10 block lg:static lg:min-h-0 lg:w-full lg:flex-1">
    <source
      type="image/webp"
      srcSet={art+"-960.webp 960w, "+art+"-1440.webp 1440w, "+art+"-1917.webp 1917w"}
      sizes="(min-width: 1024px) calc(100vw - 192px), 100vw"
    />
    <Image
      unoptimized
      src={art+"-1917.webp"}
      width={1917}
      height={1015}
      alt=""
      loading="eager"
      fetchPriority="high"
      className="block h-full w-full object-cover object-left lg:object-contain lg:object-center"
    />
   </picture>
   <div className="w-full bg-gradient-to-t from-slate-950/55 to-transparent px-5 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
    <Link href={PURCHASE_ENTRY} className="mx-auto flex min-h-12 w-full max-w-sm items-center justify-center gap-2 rounded-xl border border-white/25 bg-primary px-4 py-3 text-base font-bold text-primary-foreground shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><ShoppingCart size={20} aria-hidden="true"/> Abrir Compras</Link>
   </div>
   <section aria-label="Texto institucional da Só Sal" className="sr-only">
    <div>
     <h2>Missão</h2>
     <p>Oferecer soluções e produtos de excelência em nutrição animal, contribuindo para a produtividade do agronegócio e gerando confiança e valor para clientes, parceiros e colaboradores.</p>
    </div>
    <div>
     <h2>Visão</h2>
     <p>Ser reconhecida como uma empresa referência no agronegócio nacional, destacando-se pela excelência em produtos, serviços, processos e pelo desenvolvimento de pessoas.</p>
    </div>
    <div>
     <h2>Valores</h2>
     <ul>
      {values.map(([label,value])=><li key={label}><strong>{label}:</strong> {value}</li>)}
     </ul>
    </div>
   </section>
  </article>
 )
}
