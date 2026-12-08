export default function Progresso({ enviadas, total }: { enviadas: number; total: number }) {
  return (
    <div role="status">
      <p className="mb-1 text-sm text-navy-600">
        Enviando fotos: {enviadas} de {total}
      </p>
      <progress className="h-3 w-full" value={enviadas} max={total} />
    </div>
  );
}
