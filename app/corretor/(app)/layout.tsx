import { Cabecalho, MenuLateral } from "@/components/corretor/Navegacao";
import BarraSelecao, { ClienteDaTelaProvider } from "@/components/corretor/BarraSelecao";
import { PortaisProvider } from "@/components/corretor/PortaisProvider";
import { SelecaoProvider } from "@/components/public/SelecaoProvider";
import { exigirCorretor } from "@/lib/corretor/sessao";
import { lerIdsDestaques, lerIdsSelecionados } from "@/lib/portais/dados";

export default async function LayoutProtegido({ children }: { children: React.ReactNode }) {
  const banco = await exigirCorretor();
  // Seleção e destaques dos portais (só ids). Falha de leitura não derruba o
  // app: os botões dos portais somem até a próxima carga. Sem a coluna de
  // destaque (migração pendente) só a caixinha de destaque some.
  const [portais, destaques] = await Promise.all([
    lerIdsSelecionados(banco).catch((erro) => {
      console.error("Erro ao ler a seleção dos portais:", (erro as Error).message);
      return null;
    }),
    lerIdsDestaques(banco).catch((erro) => {
      console.error("Erro ao ler os destaques dos portais:", (erro as Error).message);
      return null;
    }),
  ]);

  return (
    <SelecaoProvider chave="bruno-vinicius-imoveis:selecao-corretor">
      <PortaisProvider selecionados={portais} destaques={destaques}>
        <ClienteDaTelaProvider>
          <Cabecalho />
          <MenuLateral />
          {/* Celular: uma coluna estreita. A partir de 1024 px: menu à esquerda
              e o conteúdo aproveita a largura. */}
          <div className="lg:pl-60">
            <main className="mx-auto max-w-xl px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-8 lg:pt-8">
              {children}
            </main>
          </div>
          <BarraSelecao />
        </ClienteDaTelaProvider>
      </PortaisProvider>
    </SelecaoProvider>
  );
}
