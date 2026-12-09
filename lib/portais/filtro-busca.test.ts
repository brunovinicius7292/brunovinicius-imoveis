// @vitest-environment node
// Filtro "Anunciados nos portais" da busca do corretor. A API do Jarvis não
// ganha esse parâmetro: ele fica fora de PARAMETROS_FILTRO.
import { describe, expect, it } from "vitest";
import { criarSupabaseFake } from "@/test/fakeSupabaseClient";
import { buscarImoveis } from "@/lib/corretor/consulta-imoveis";
import {
  contarFiltrosAtivos,
  lerFiltros,
  paraParametros,
  PARAMETROS_FILTRO,
} from "@/lib/corretor/filtros-imoveis";
import { lerParametros } from "@/lib/corretor/api";
import type { Banco } from "@/lib/corretor/repositorio";

const ler = (consulta: string) => lerFiltros((nome) => new URLSearchParams(consulta).get(nome) ?? undefined);

describe("filtro Anunciados nos portais", () => {
  it("é lido da URL da tela e volta para ela", () => {
    const { filtros, erros } = ler("portais=true");
    expect(erros).toEqual({});
    expect(filtros.portais).toBe(true);
    expect(contarFiltrosAtivos(filtros)).toBe(1);
    expect(paraParametros(filtros).toString()).toBe("portais=true");
    expect(ler("").filtros.portais).toBeUndefined();
    expect(ler("portais=talvez").erros.portais).toBeDefined();
  });

  it("a API continua recusando o parâmetro", () => {
    expect(PARAMETROS_FILTRO).not.toContain("portais");
    const requisicao = new Request("https://x.test/api/corretor/v1/imoveis?portais=true");
    expect(() => lerParametros(requisicao, PARAMETROS_FILTRO)).toThrow();
  });

  it("a busca traz só os marcados", async () => {
    const fake = criarSupabaseFake();
    const base = { tipo: "Casa", finalidade: "venda", preco: 1, cidade: "Itabuna", bairro: "Centro", publicado: true };
    fake.db.imoveis = [
      { id: "a", titulo: "a", criado_em: "2026-05-01T00:00:00Z", anunciar_portais: true, ...base },
      { id: "b", titulo: "b", criado_em: "2026-05-02T00:00:00Z", anunciar_portais: false, ...base },
      { id: "c", titulo: "c", criado_em: "2026-05-03T00:00:00Z", ...base },
    ];
    const { itens } = await buscarImoveis(
      fake.client as unknown as Banco,
      { portais: true, ordem: "recentes" },
      { agrupar: false }
    );
    expect(itens.map((i) => i.imovel.id)).toEqual(["a"]);
    expect(itens[0].imovel.anunciarPortais).toBe(true);
  });
});
