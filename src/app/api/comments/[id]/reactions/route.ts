import { commentRoutes } from "@/lib/comments/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) { return commentRoutes().react(request, (await context.params).id); }
