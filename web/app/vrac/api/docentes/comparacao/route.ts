import { FacultyInputError } from "../../../../../lib/faculty";
import { facultyComparisonCsv } from "../../../../../lib/faculty-comparison";
import { getFacultyComparison } from "../../../../../lib/faculty-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const filters = Object.fromEntries([...new Set(query.keys())].map((key) => {
    const values = query.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));
  const headers = { "Cache-Control": "private, no-store" };
  try {
    return new Response(facultyComparisonCsv(await getFacultyComparison(filters)), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vrac-comparacao-docente-ficticia.csv"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const invalid = error instanceof FacultyInputError;
    return Response.json(
      { message: invalid ? error.message : "A fonte fictícia está indisponível." },
      { status: invalid ? 400 : 503, headers },
    );
  }
}
