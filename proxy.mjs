import { next } from '@vercel/functions';
import { access } from './deploy-vercel/access.mjs';

export default async function proxy(request) {
  return await access(request, process.env.VISOR_ACCESS_PASSWORD) ?? next();
}
