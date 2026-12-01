import { FacultyInputError } from "../../../../../../lib/faculty";
import { getFacultyWorkloadClasses } from "../../../../../../lib/faculty-server";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const raw = Object.fromEntries([...new Set(query.keys())].map((key) => {
    const values = query.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));
  try {
    const turmas = await getFacultyWorkloadClasses(raw);
    if (turmas === null) {
      return Response.json({ message: "O vínculo não pertence a este recorte." }, { status: 404, headers });
    }
    return Response.json({ turmas }, { headers });
  } catch (error) {
    const invalid = error instanceof FacultyInputError;
    return Response.json(
      { message: invalid ? error.message : "A amostra fictícia de carga horária está indisponível." },
      { status: invalid ? 400 : 503, headers },
    );
  }
}
