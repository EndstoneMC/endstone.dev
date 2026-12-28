import { releasedLlms } from '@/lib/source';

export const revalidate = false;

export async function GET() {
  return (await releasedLlms.serve('/llms-full.txt'))!;
}
