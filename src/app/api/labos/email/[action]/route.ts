import {labosSignIn} from '@/lib/labos-sign-in/runtime';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export async function POST(request: Request, {params}: {params: Promise<{action: string}>}) {
  return labosSignIn().email(request, (await params).action);
}
