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
  <article className="flex min-w-0 flex-1 flex-col lg:min-h-0" aria-labelledby="inicio-institucional">
   <h1 id="inicio-institucional" className="sr-only">Missão, Visão e Valores</h1>
   <picture className="central-home-art block w-full shrink-0 lg:min-h-0 lg:flex-1">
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
      className="block h-auto w-full lg:h-full lg:object-contain"
    />
   </picture>
   <div className="bg-background px-5 pt-5 lg:hidden">
    <Link href={PURCHASE_ENTRY} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-base font-bold text-primary-foreground"><ShoppingCart size={20}/> Abrir Compras</Link>
   </div>
   <section aria-label="Texto institucional da Só Sal" className="space-y-4 bg-background p-5 text-sm leading-relaxed lg:sr-only">
    <div>
     <h2 className="font-bold text-primary">Missão</h2>
     <p>Oferecer soluções e produtos de excelência em nutrição animal, contribuindo para a produtividade do agronegócio e gerando confiança e valor para clientes, parceiros e colaboradores.</p>
    </div>
    <div>
     <h2 className="font-bold text-primary">Visão</h2>
     <p>Ser reconhecida como uma empresa referência no agronegócio nacional, destacando-se pela excelência em produtos, serviços, processos e pelo desenvolvimento de pessoas.</p>
    </div>
    <div>
     <h2 className="font-bold text-primary">Valores</h2>
     <ul className="mt-1 space-y-1">
      {values.map(([label,value])=><li key={label}><strong>{label}:</strong> {value}</li>)}
     </ul>
    </div>
   </section>
  </article>
 )
}
