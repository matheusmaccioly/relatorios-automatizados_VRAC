import { FacultyInputError } from "../../../../../lib/faculty";
import { facultyWorkloadCsv } from "../../../../../lib/faculty-workload";
import { getFacultyWorkload } from "../../../../../lib/faculty-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const raw = Object.fromEntries([...new Set(query.keys())].map((key) => {
    const values = query.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const type = raw.tabela ?? "docentes";
    if (type !== "docentes" && type !== "turmas") throw new FacultyInputError("Selecione uma tabela disponível.");
    return new Response(facultyWorkloadCsv(await getFacultyWorkload(raw), type), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="vrac-carga-horaria-${type}-ficticio.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const invalid = error instanceof FacultyInputError;
    return Response.json(
      { message: invalid ? error.message : "A amostra fictícia de carga horária está indisponível." },
      { status: invalid ? 400 : 503, headers },
    );
  }
}
