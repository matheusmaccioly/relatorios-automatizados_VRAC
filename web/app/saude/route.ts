export const dynamic = "force-dynamic";

export function GET() {
  const versao = process.env.VRAC_VERSAO;
  return Response.json({ ok: true, ...(versao ? { versao } : {}) }, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
