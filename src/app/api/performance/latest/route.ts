import { performanceLatestResponse } from '@/lib/field-velocity/performance-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() { return performanceLatestResponse(); }
