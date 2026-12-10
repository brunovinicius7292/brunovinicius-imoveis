// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";
import { gerarFeed } from "@/lib/portais/feed";
import { lerConfiguracaoFeed } from "@/lib/portais/configuracao";
import { LIMITE_ANUNCIOS_PORTAIS, PUBLICATION_TYPE_DESTAQUE, PUBLICATION_TYPE_PADRAO } from "@/lib/portais/limite";
import type { Banco } from "@/lib/corretor/repositorio";

let fake: SupabaseFake;
const banco = () => fake.client as unknown as Banco;
const config = { ...lerConfiguracaoFeed({}), email: "contato@exemplo.com.br" };

function linha(n: number, mudancas: Record<string, unknown> = {}) {
  return {
    id: `imovel-${n}`,
    codigo: `COD-${n}`,
    titulo: `Apartamento número ${n} no Centro`,
    descricao: "Apartamento amplo, com sala, cozinha, área de serviço e boa ventilação natural.",
    tipo: "Apartamento",
    finalidade: "venda",
    preco: 300000,
    preco_aluguel: null,
    cidade: "Itabuna",
    bairro: "Centro",
    cep: "45600-000",
    quartos: 2,
    banheiros: 1,
    vagas: 1,
    area_m2: 70,
    publicado: true,
    status: "disponivel",
    anunciar_portais: true,
    slug: `ap-${n}`,
    video_youtube_url: null,
    criado_em: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
    // Campos internos que nunca podem ir para o feed.
    observacoes_internas: "SEGREDO-INTERNO",
    ...mudancas,
  };
}

function comFotos(imovelId: string, quantidade = 5, mime = "image/jpeg") {
  for (let i = 0; i < quantidade; i++) {
    fake.db.imovel_fotos.push({ id: `${imovelId}-f${i}`, imovel_id: imovelId, url: `${imovelId}/${i}.jpg`, ordem: i });
  }
  return mime;
}

beforeEach(() => {
  fake = criarSupabaseFake();
  fake.db.clientes = [
    { id: "c1", nome: "Maria Cliente Secreta", whatsapp: "73988887777", observacoes: "quer pagar à vista" },
  ];
  // Listagem do Storage: todas as fotos são JPG de 1 MB, exceto as marcadas.
  fake.storage.list.mockImplementation(async (pasta: string) => ({
    data: fake.db.imovel_fotos
      .filter((foto) => foto.url.startsWith(`${pasta}/`))
      .map((foto) => ({
        name: foto.url.slice(pasta.length + 1),
        metadata: { mimetype: foto.mime ?? "image/jpeg", size: foto.bytes ?? 1024 * 1024 },
      })),
    error: null,
  }));
});

const listingIds = (xml: string) => [...xml.matchAll(/<ListingID>([^<]+)<\/ListingID>/g)].map((m) => m[1]);
// ListingID -> PublicationType de cada anúncio do XML.
const tipos = (xml: string) =>
  Object.fromEntries(
    [...xml.matchAll(/<ListingID>([^<]+)<\/ListingID>[\s\S]*?<PublicationType>([^<]+)<\/PublicationType>/g)].map(
      (m) => [m[1], m[2]]
    )
  );

describe("gerarFeed", () => {
  it("só entram imóveis selecionados, publicados e completos", async () => {
    fake.db.imoveis.push(
      linha(1),
      linha(2, { publicado: false }), // despublicado
      linha(3, { anunciar_portais: false }), // não selecionado
      linha(4, { cep: null }), // incompleto
      linha(5, { tipo: "Lançamentos" }), // sem tipo de portal
      linha(6)
    );
    for (const n of [1, 2, 3, 4, 5]) comFotos(`imovel-${n}`);
    comFotos("imovel-6", 3); // poucas fotos

    const resultado = await gerarFeed(banco(), config);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(listingIds(resultado.xml)).toEqual(["COD-1"]);
    expect(resultado.anuncios).toBe(1);
  });

  it("PublicationType de destaque só para os selecionados com destaque_portais; os outros vão como padrão", async () => {
    fake.db.imoveis.push(
      linha(1, { destaque_portais: true }),
      linha(2, { destaque_portais: false }),
      linha(3), // linha sem o campo (como antes da migração)
      linha(4, { anunciar_portais: false, destaque_portais: true }) // destaque sem seleção: fora do feed
    );
    for (const n of [1, 2, 3, 4]) comFotos(`imovel-${n}`);
    const resultado = await gerarFeed(banco(), config);
    if (!resultado.ok) throw new Error("feed falhou");
    expect(tipos(resultado.xml)).toEqual({
      "COD-1": PUBLICATION_TYPE_DESTAQUE,
      "COD-2": PUBLICATION_TYPE_PADRAO,
      "COD-3": PUBLICATION_TYPE_PADRAO,
    });
  });

  it("sem a coluna destaque_portais (migração pendente) o feed sai normal, todos como padrão", async () => {
    fake.colunasAusentes.imoveis = ["destaque_portais"];
    fake.db.imoveis.push(linha(1), linha(2));
    comFotos("imovel-1");
    comFotos("imovel-2");
    const resultado = await gerarFeed(banco(), config);
    if (!resultado.ok) throw new Error("feed falhou");
    expect(tipos(resultado.xml)).toEqual({ "COD-1": PUBLICATION_TYPE_PADRAO, "COD-2": PUBLICATION_TYPE_PADRAO });
  });

  it("imóvel excluído some do feed", async () => {
    fake.db.imoveis.push(linha(1), linha(2));
    comFotos("imovel-1");
    comFotos("imovel-2");
    fake.db.imoveis.splice(1, 1);
    const resultado = await gerarFeed(banco(), config);
    expect(resultado.ok && listingIds(resultado.xml)).toEqual(["COD-1"]);
  });

  it(`nunca passa de ${LIMITE_ANUNCIOS_PORTAIS} anúncios`, async () => {
    for (let n = 1; n <= LIMITE_ANUNCIOS_PORTAIS + 5; n++) {
      fake.db.imoveis.push(linha(n));
      comFotos(`imovel-${n}`);
    }
    const resultado = await gerarFeed(banco(), config);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const ids = listingIds(resultado.xml);
    expect(ids).toHaveLength(LIMITE_ANUNCIOS_PORTAIS);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("não contém dados de clientes nem campos internos", async () => {
    fake.db.imoveis.push(linha(1));
    comFotos("imovel-1");
    const tabelas: string[] = [];
    const from = fake.client.from.bind(fake.client);
    fake.client.from = (tabela: string) => {
      tabelas.push(tabela);
      return from(tabela);
    };

    const resultado = await gerarFeed(banco(), config);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(tabelas.every((t) => t === "imoveis" || t === "imovel_fotos")).toBe(true);
    for (const proibido of ["Maria Cliente Secreta", "73988887777", "quer pagar", "SEGREDO-INTERNO", "observacoes"]) {
      expect(resultado.xml).not.toContain(proibido);
    }
  });

  it("fotos fora do padrão ficam de fora e a capa vem marcada como principal", async () => {
    fake.db.imoveis.push(linha(1));
    comFotos("imovel-1", 7);
    fake.db.imovel_fotos[5].mime = "image/png";
    fake.db.imovel_fotos[6].bytes = 8 * 1024 * 1024;
    const resultado = await gerarFeed(banco(), config);
    if (!resultado.ok) throw new Error("feed falhou");
    const itens = [...resultado.xml.matchAll(/<Item medium="image"( primary="true")?>([^<]+)<\/Item>/g)];
    expect(itens).toHaveLength(5);
    expect(itens[0][1]).toBe(' primary="true"');
    expect(itens[0][2]).toMatch(/imovel-1\/0\.jpg$/);
    expect(itens.filter((i) => i[1])).toHaveLength(1);
  });

  it("sem e-mail configurado não gera o feed", async () => {
    expect(await gerarFeed(banco(), { ...config, email: null })).toEqual({ ok: false, motivo: "sem_email" });
  });

  it("falha ao conferir as fotos vira erro (503), não feed vazio", async () => {
    fake.db.imoveis.push(linha(1));
    comFotos("imovel-1");
    fake.storage.list.mockResolvedValueOnce({ data: null, error: { message: "fora do ar" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await gerarFeed(banco(), config)).toEqual({ ok: false, motivo: "erro" });
  });

  it("sem coluna anunciar_portais (migração pendente) gera feed vazio e válido", async () => {
    fake.client.from = () =>
      ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                order: async () => ({ data: null, error: { code: "42703", message: "column imoveis.anunciar_portais does not exist" } }),
              }),
            }),
          }),
        }),
      }) as any;
    const resultado = await gerarFeed(banco(), config);
    expect(resultado.ok && resultado.anuncios).toBe(0);
  });
});
