import { describe, expect, it } from "vitest";
import {
  contarFiltrosAtivos,
  filtrosDoCliente,
  lerFiltros,
  paraParametros,
} from "@/lib/corretor/filtros-imoveis";
import { mascararReais } from "@/components/corretor/PainelFiltros";

const ler = (consulta: string) => {
  const parametros = new URLSearchParams(consulta);
  return lerFiltros((nome) => parametros.get(nome) ?? undefined);
};

describe("filtros na URL", () => {
  it("vai e volta sem perder nada", () => {
    const consulta =
      "q=casa&finalidade=aluguel&categoria=Casa&bairro=Centro&quartos_min=2&vagas=1" +
      "&preco_min=500&preco_max=2000&publicado=false&ordem=preco_desc";
    const { filtros, erros } = ler(consulta);
    expect(erros).toEqual({});
    expect(paraParametros(filtros).toString()).toBe(consulta);
    expect(contarFiltrosAtivos(filtros)).toBe(8); // busca e ordem não contam
  });

  it("valor inválido é apontado e ignorado", () => {
    const { filtros, erros } = ler("finalidade=troca&ordem=area&quartos_min=1.5&preco_min=-1");
    expect(Object.keys(erros).sort()).toEqual(["finalidade", "ordem", "preco_min", "quartos_min"]);
    expect(contarFiltrosAtivos(filtros)).toBe(0);
    expect(filtros.ordem).toBe("recentes");
  });

  it("critérios do cliente: mínimo 0 e valor vazio não viram filtro", () => {
    const cliente = { finalidade: "venda" as const, quartosMin: 2 as const, vagasMin: 0 as const };
    expect(paraParametros(filtrosDoCliente({ ...cliente, valorMax: 300000 })).toString()).toBe(
      "finalidade=venda&quartos_min=2&preco_max=300000"
    );
    expect(paraParametros(filtrosDoCliente(cliente)).toString()).toBe(
      "finalidade=venda&quartos_min=2"
    );
  });

  it("máscara em reais", () => {
    expect(mascararReais("250000").replace(/\s/g, " ")).toBe("R$ 250.000");
    expect(mascararReais("R$ 1.500,50").replace(/\s/g, " ")).toBe("R$ 1.500");
    expect(mascararReais("R$ ")).toBe("");
  });
});
