import {labosSignIn} from '@/lib/labos-sign-in/runtime';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export async function GET(request: Request) { return labosSignIn().callback(request); }
