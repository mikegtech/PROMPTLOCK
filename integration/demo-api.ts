export async function handleDemoRequest(_request: Request): Promise<Response> {
  return Response.json({ error: 'DEMO_API_NOT_INTEGRATED' }, { status: 503 });
}
