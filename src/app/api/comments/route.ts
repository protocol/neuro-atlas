import { commentRoutes } from "@/lib/comments/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function GET(request: Request) { return commentRoutes().list(request); }
export async function POST(request: Request) { return commentRoutes().create(request); }
