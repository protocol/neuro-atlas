import { commentRoutes } from "@/lib/comments/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) { return commentRoutes().edit(request, (await context.params).id); }
export async function DELETE(request: Request, context: Context) { return commentRoutes().remove(request, (await context.params).id); }
