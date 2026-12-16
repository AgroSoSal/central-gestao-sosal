import Image from "next/image"

const art="/brand/sosal-missao-visao-valores"
const values=[
 ["Respeito","Pessoas em primeiro lugar, com ética e união."],
 ["Resultado","Compromisso com a eficiência e a sustentabilidade."],
 ["Tradição","Legado e princípios que sustentam nossa evolução."],
 ["Satisfação do cliente","Excelência e atenção à experiência do cliente."],
] as const

export default function Home(){
 return (
  <article className="mx-auto w-full max-w-[1540px] min-w-0 space-y-5 py-2" aria-labelledby="inicio-institucional">
   <h1 id="inicio-institucional" className="sr-only">Missão, Visão e Valores</h1>
   <picture className="block overflow-hidden rounded-xl border border-border bg-[#f4f3f2] shadow-sm sm:rounded-2xl">
    <source
      type="image/webp"
      srcSet={art+"-960.webp 960w, "+art+"-1440.webp 1440w, "+art+"-1917.webp 1917w"}
      sizes="(min-width: 1870px) 1540px, (min-width: 1024px) calc(100vw - 328px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
    />
    <Image
      unoptimized
      src={art+"-1917.webp"}
      width={1917}
      height={1015}
      alt=""
      loading="eager"
      fetchPriority="high"
      className="block h-auto w-full"
    />
   </picture>
   <section aria-label="Texto institucional da Só Sal" className="erp-surface space-y-4 rounded-xl border border-border p-4 text-sm leading-relaxed xl:sr-only">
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
