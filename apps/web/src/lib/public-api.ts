/**
 * Public data of the site (seção 9.2). Responses are validated with the shared schemas, so
 * an API change shows up as a clear error instead of a broken page.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { publicBarberSchema, publicContentSchema, publicServiceSchema } from '@seorafa/shared';
import { api } from './api';

const list = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });

export const publicKeys = {
  content: ['public', 'content'] as const,
  services: ['public', 'services'] as const,
  barbers: ['public', 'barbers'] as const,
};

// The API caches these for 60s (Cache-Control); the site keeps them fresh for as long.
const staleTime = 60_000;

export const useSiteContent = () =>
  useQuery({
    queryKey: publicKeys.content,
    queryFn: async () => publicContentSchema.parse(await api('/public/content')),
    staleTime,
  });

export const usePublicServices = () =>
  useQuery({
    queryKey: publicKeys.services,
    queryFn: async () => list(publicServiceSchema).parse(await api('/public/services')).items,
    staleTime,
  });

export const usePublicBarbers = () =>
  useQuery({
    queryKey: publicKeys.barbers,
    queryFn: async () => list(publicBarberSchema).parse(await api('/public/barbers')).items,
    staleTime,
  });
