// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";
import { comIndiceUnicoDeCodigo } from "@/test/indiceUnicoCodigo";
import {
  codigoEmUso,
  executarRenumeracao,
  gravarComCodigo,
  proximoCodigo,
  simularRenumeracao,
} from "@/lib/imoveis/codigo-servidor";
import type { Banco } from "@/lib/corretor/repositorio";

let fake: SupabaseFake;
const banco = () => fake.client as unknown as Banco;

const linha = (id: string, tipo: string, dia: number, codigo: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  titulo: `Imóvel ${id}`,
  tipo,
  codigo,
  preco: 100000,
  bairro: "Centro",
  slug: `slug-${id}`,
  criado_em: `2026-01-${String(dia).padStart(2, "0")}T12:00:00Z`,
  ...extra,
});

const codigos = () => Object.fromEntries(fake.db.imoveis.map((l) => [l.id, l.codigo]));

beforeEach(() => {
  fake = criarSupabaseFake();
});

describe("próximo código e repetição", () => {
  it("usa o maior número do prefixo + 1", async () => {
    fake.db.imoveis.push(linha("1", "Apartamento", 1, "AP004"), linha("2", "Casa", 2, "CA009"), linha("3", "Apartamento", 3, "ap010"));
    expect(await proximoCodigo(banco(), "apartamento")).toBe("AP011");
    expect(await proximoCodigo(banco(), "Terreno")).toBe("TE001");
  });

  it("detecta código repetido sem diferenciar maiúsculas, ignorando o próprio imóvel", async () => {
    fake.db.imoveis.push(linha("1", "Casa", 1, "CA001"));
    expect(await codigoEmUso(banco(), "ca001")).toBe(true);
    expect(await codigoEmUso(banco(), "CA001", "1")).toBe(false);
    expect(await codigoEmUso(banco(), "CA002")).toBe(false);
  });
});

describe("gravarComCodigo", () => {
  const inserir = (tipo: string) => (codigo: string) =>
    fake.client.from("imoveis").insert(linha(`novo-${codigo}`, tipo, 9, codigo)).select("id").single();

  it("gera o código quando não foi informado", async () => {
    fake.db.imoveis.push(linha("1", "Casa", 1, "CA003"));
    const resultado = await gravarComCodigo(banco(), "Casa", null, inserir("Casa"));
    expect(resultado).toMatchObject({ tipo: "ok", codigo: "CA004" });
  });

  it("respeita o código informado, se não repetir", async () => {
    const resultado = await gravarComCodigo(banco(), "Casa", " MEU-1 ", inserir("Casa"));
    expect(resultado).toMatchObject({ tipo: "ok", codigo: "MEU-1" });
  });

  it("recusa código informado repetido, sem gravar", async () => {
    fake.db.imoveis.push(linha("1", "Casa", 1, "CA001"));
    const resultado = await gravarComCodigo(banco(), "Casa", "ca001", inserir("Casa"));
    expect(resultado).toEqual({ tipo: "codigo_repetido", codigo: "ca001" });
    expect(fake.db.imoveis).toHaveLength(1);
  });

  it("cadastro simultâneo: se o código gerado repetir, gera de novo e tenta mais uma vez", async () => {
    fake.db.imoveis.push(linha("1", "Casa", 1, "CA001"));
    let primeira = true;
    // Outro cadastro grava CA002 no instante entre calcular e gravar.
    comIndiceUnicoDeCodigo(fake, (codigo) => {
      if (primeira && codigo === "CA002") {
        primeira = false;
        fake.db.imoveis.push(linha("concorrente", "Casa", 2, "CA002"));
      }
    });
    const resultado = await gravarComCodigo(banco(), "Casa", null, inserir("Casa"));
    expect(resultado).toMatchObject({ tipo: "ok", codigo: "CA003" });
    const todos = fake.db.imoveis.map((l) => l.codigo);
    expect(new Set(todos).size).toBe(todos.length);
  });

  it("se repetir de novo na segunda tentativa, desiste com erro", async () => {
    comIndiceUnicoDeCodigo(fake, (codigo) => {
      fake.db.imoveis.push(linha(`concorrente-${codigo}`, "Casa", 2, codigo));
    });
    await expect(gravarComCodigo(banco(), "Casa", null, inserir("Casa"))).rejects.toThrow(/duplicate key/);
  });
});

describe("renumeração em lote", () => {
  function cenario() {
    fake.db.imoveis.push(
      linha("a", "Apartamento", 1, "AP002"), // mais antigo, deveria ser AP001
      linha("b", "Apartamento", 2, "AP001"), // troca com o de cima
      linha("c", "Casa", 3, "XYZ-9"), // fora do padrão
      linha("d", "Sala comercial", 4, null),
      linha("e", "Casa", 5, "CA001") // vai virar CA002
    );
  }
  const esperado = { a: "AP001", b: "AP002", c: "CA001", d: "SC001", e: "CA002" };

  it("troca todos sem colisão, mesmo com índice único, e só altera o código", async () => {
    cenario();
    comIndiceUnicoDeCodigo(fake);
    const antes = JSON.parse(JSON.stringify(fake.db.imoveis));
    const { itens } = await simularRenumeracao(banco());
    const resultado = await executarRenumeracao(banco(), itens);
    expect(resultado).toEqual({ trocados: 5, jaCertos: 0, erros: [] });
    expect(codigos()).toEqual(esperado);
    // Nenhum outro campo mudou.
    for (const linhaAntes of antes) {
      const depois = fake.db.imoveis.find((l) => l.id === linhaAntes.id)!;
      expect({ ...depois, codigo: null }).toEqual({ ...linhaAntes, codigo: null });
    }
  });

  it("rodar de novo não troca nada (repetível)", async () => {
    cenario();
    comIndiceUnicoDeCodigo(fake);
    await executarRenumeracao(banco(), (await simularRenumeracao(banco())).itens);
    const segunda = await executarRenumeracao(banco(), (await simularRenumeracao(banco())).itens);
    expect(segunda).toEqual({ trocados: 0, jaCertos: 5, erros: [] });
    expect(codigos()).toEqual(esperado);
  });

  it("interrompida no meio, a nova execução chega ao mesmo estado final, sem repetidos", async () => {
    cenario();
    comIndiceUnicoDeCodigo(fake);
    const hashAntes = (await simularRenumeracao(banco())).hash;

    // Falha ao gravar o código final de "a" e "c" na primeira execução.
    const comIndice = fake.client.from;
    let falhas = 0;
    fake.client.from = ((tabela: string) => {
      const builder: any = comIndice(tabela);
      const update = builder.update;
      builder.update = (payload: any) => {
        const passo = update(payload);
        return {
          eq: (coluna: string, id: string) =>
            ["AP001", "CA001"].includes(payload.codigo) && falhas++ < 2
              ? Promise.resolve({ data: null, error: { message: "conexão caiu" } })
              : passo.eq(coluna, id),
        };
      };
      return builder;
    }) as any;

    const primeira = await executarRenumeracao(banco(), (await simularRenumeracao(banco())).itens);
    expect(primeira.erros).toHaveLength(2);
    expect(Object.values(codigos()).filter((c) => String(c).startsWith("TMP-"))).toHaveLength(2);

    // O mesmo arquivo de referência continua valendo para terminar.
    const plano = await simularRenumeracao(banco());
    expect(plano.hash).toBe(hashAntes);
    const segunda = await executarRenumeracao(banco(), plano.itens);
    expect(segunda.erros).toEqual([]);
    expect(codigos()).toEqual(esperado);
    const finais = Object.values(codigos());
    expect(new Set(finais).size).toBe(finais.length);
  });
});
