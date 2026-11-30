import { FacultyInputError } from "../../../../../lib/faculty";
import { facultyHistoryCsv } from "../../../../../lib/faculty-history";
import { getFacultyHistory } from "../../../../../lib/faculty-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const filters = Object.fromEntries([...new Set(query.keys())].map((key) => {
    const values = query.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const result = await getFacultyHistory(filters);
    return new Response(facultyHistoryCsv(result), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vrac-historico-docente-ficticio.csv"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const invalid = error instanceof FacultyInputError;
    return Response.json(
      { message: invalid ? error.message : "A amostra fictícia do histórico está indisponível." },
      { status: invalid ? 400 : 503, headers },
    );
  }
}
