import { openapiDocument } from '@/lib/plugins/openapi';

export const revalidate = false;

export function GET() {
  return Response.json(openapiDocument);
}
