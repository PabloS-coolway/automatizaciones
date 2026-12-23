import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/** Opciones explícitas del cliente (solo tests de integración); en la app no se inyectan. */
export const PRISMA_OPCIONES = Symbol('PRISMA_OPCIONES');

/** Conexiones por cliente Prisma si la URL no dice otra cosa. */
export const LIMITE_CONEXIONES_POR_DEFECTO = 5;

/**
 * AUTO-81 · Pone `connection_limit` a la URL de la base de datos si no lo trae.
 *
 * Sin él, Prisma abre tantas conexiones como núcleos*2+1 VE la máquina, y en App Platform ve los del servidor anfitrión,
 * no la vCPU del contenedor: decenas de conexiones por cliente. La base de datos de desarrollo de DigitalOcean admite
 * muy pocas, y desde AUTO-86 cada petición consulta al usuario: el 23-dic-2026, al abrir la portada, se agotaron
 * («remaining connection slots are reserved…») y el panel echó a Pablo al login.
 */
export function urlConLimite(url: string | undefined, limite = LIMITE_CONEXIONES_POR_DEFECTO): string | undefined {
  if (!url) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.has('connection_limit')) u.searchParams.set('connection_limit', String(limite));
    return u.toString();
  } catch {
    return url; // URL rara: mejor no tocarla que romper el arranque.
  }
}

/** Cliente Prisma como servicio NestJS (conexión lazy; cierra al apagar). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Optional() @Inject(PRISMA_OPCIONES) opciones?: Prisma.PrismaClientOptions) {
    const limite = Number(process.env.DB_CONNECTION_LIMIT) || LIMITE_CONEXIONES_POR_DEFECTO;
    const url = urlConLimite(opciones?.datasources?.db?.url ?? process.env.DATABASE_URL, limite);
    super({ ...opciones, ...(url ? { datasources: { db: { url } } } : {}) });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
