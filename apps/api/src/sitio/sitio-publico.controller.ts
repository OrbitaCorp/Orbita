import { Controller, Get } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { SitioService } from './sitio.service';

// Lo que orbita.site muestra hoy: el contenido publicado y la temática vigente
// (la publicada, o la de una programación mientras dura). Lo leen la landing en
// el navegador y Vercel al regenerar la portada. Público: es exactamente lo que
// ve cualquiera que entra al sitio; el borrador, las plantillas y el historial
// nunca salen por acá.
@Controller('sitio')
export class SitioPublicoController {
  constructor(private readonly sitio: SitioService) {}

  @Get()
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  publico() {
    return this.sitio.publico();
  }
}
