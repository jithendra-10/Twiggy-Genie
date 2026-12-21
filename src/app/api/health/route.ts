export function GET() {
  return Response.json({ ok: true, service: "twiggy-genie", time: new Date().toISOString() });
}
