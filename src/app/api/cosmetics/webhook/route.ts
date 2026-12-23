import { sandboxEnabled, processStoreEvent } from "@/lib/cosmetics/store";
export async function POST(req: Request) {
  if (!sandboxEnabled()) return new Response(null, { status: 404 });
  try {
    return new Response(null, {
      status: await processStoreEvent(await req.text(), req.headers.get("stripe-signature")),
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
