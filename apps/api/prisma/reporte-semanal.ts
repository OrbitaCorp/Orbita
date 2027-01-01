// Genera el reporte semanal de un negocio y muestra el link para abrirlo.
// Sirve para verlo en local mientras no sale solo por WhatsApp.
//
//   pnpm reporte:semanal <subdominio>             → última semana completa
//   pnpm reporte:semanal <subdominio> --esta      → semana en curso (hasta hoy)
//   pnpm reporte:semanal <subdominio> 2026-11-30  → semana de ese lunes
//
// Usa el .env local (base de DEV). Con WEB_URL cambia la base del link
// (por defecto http://localhost:3001).
import { PrismaClient } from '@prisma/client';
import { PosReportesService } from '../src/pos/pos-reportes.service';
import { PosService } from '../src/pos/pos.service';
import { WeeklyReportsService, lunesDe } from '../src/weekly-reports/weekly-reports.service';

async function main() {
  const [subdominio, semanaArg] = process.argv.slice(2);
  if (!subdominio) throw new Error('Falta el subdominio: pnpm reporte:semanal <subdominio> [--esta | AAAA-MM-DD]');
  const prisma = new PrismaClient();
  try {
    const negocio = await prisma.business.findUnique({ where: { subdomain: subdominio }, select: { id: true, name: true } });
    if (!negocio) throw new Error(`No hay ningún negocio con el subdominio "${subdominio}".`);
    const semana = semanaArg === '--esta' ? lunesDe(new Date()) : semanaArg;
    const servicio = new WeeklyReportsService(prisma as never, undefined, undefined, new PosReportesService(prisma as never, new PosService(prisma as never, {} as never)));
    const { token, data } = await servicio.generar(negocio.id, semana);
    const web = process.env.WEB_URL ?? 'http://localhost:3001';
    console.log(`${negocio.name} — semana del ${data.semana.desde} al ${data.semana.hasta}`);
    console.log(
      `Ventas $${data.ventas.total} · ${data.ventas.pedidos} ${data.pos ? 'ventas' : 'pedidos'} · ${data.visitas.total} visitas · ${data.vistasProductos.total} vistas de productos`,
    );
    console.log(`${web}/reporte/${token}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
