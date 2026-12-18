import { publicRevision } from "@/lib/public-tournament";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const result = await publicRevision((await params).token);
  return Response.json(result, { status: result ? 200 : 404, headers: { "Cache-Control": "no-store" } });
}
