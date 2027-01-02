import { plugins } from '@/lib/plugins';
import { getPlugin } from '@/lib/plugins/openapi';

export const revalidate = false;
export const dynamicParams = false;

export async function GET(_req: Request, { params }: RouteContext<'/api/v1/plugins/[name]'>) {
  return Response.json(getPlugin((await params).name));
}

export function generateStaticParams() {
  return plugins.map(({ slug }) => ({ name: slug }));
}
