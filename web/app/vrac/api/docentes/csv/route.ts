import { FacultyInputError, facultyCsv } from "../../../../../lib/faculty";
import { getFacultyOverview } from "../../../../../lib/faculty-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const filters = Object.fromEntries([...new Set(query.keys())].map((key) => {
    const values = query.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));

  try {
    const { rows } = await getFacultyOverview(filters);
    return new Response(facultyCsv(rows), {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vrac-docentes-ficticio.csv"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const invalid = error instanceof FacultyInputError;
    const message = invalid ? error.message : "Banco fictício indisponível. Tente novamente.";
    return Response.json({ message }, { status: invalid ? 400 : 503, headers: privateHeaders });
  }
}
