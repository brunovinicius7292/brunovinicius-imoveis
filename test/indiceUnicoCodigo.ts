// Simula no banco falso o índice único de código (imoveis_codigo_unico_idx):
// insert/update que repetiria um código (sem diferenciar maiúsculas e espaços)
// devolve o erro 23505 do Postgres, como o banco real.
import type { SupabaseFake } from "@/test/fakeSupabaseClient";

const chave = (codigo: unknown) => (typeof codigo === "string" ? codigo.trim().toUpperCase() : "");
const ERRO = {
  code: "23505",
  message: 'duplicate key value violates unique constraint "imoveis_codigo_unico_idx"',
};

export function comIndiceUnicoDeCodigo(fake: SupabaseFake, antesDeGravar?: (codigo: string) => void) {
  const original = fake.client.from.bind(fake.client);
  const repetido = (codigo: unknown, id?: string) =>
    !!chave(codigo) && fake.db.imoveis.some((linha) => linha.id !== id && chave(linha.codigo) === chave(codigo));
  const falhar = () => Promise.resolve({ data: null, error: ERRO });

  fake.client.from = ((tabela: string) => {
    const builder: any = original(tabela);
    if (tabela !== "imoveis") return builder;

    const insertOriginal = builder.insert.bind(builder);
    builder.insert = (payload: any) => {
      if (typeof payload?.codigo === "string") antesDeGravar?.(payload.codigo);
      if (!repetido(payload?.codigo)) return insertOriginal(payload);
      const erro = { select: () => erro, single: () => erro, then: (ok: any, nok: any) => falhar().then(ok, nok) };
      return erro;
    };

    const updateOriginal = builder.update.bind(builder);
    builder.update = (payload: any) => {
      if (!("codigo" in (payload ?? {}))) return updateOriginal(payload);
      return {
        eq: (coluna: string, id: string) => ({
          then: (ok: any, nok: any) =>
            (repetido(payload.codigo, id) ? falhar() : updateOriginal(payload).eq(coluna, id)).then(ok, nok),
        }),
      };
    };
    return builder;
  }) as any;
}
