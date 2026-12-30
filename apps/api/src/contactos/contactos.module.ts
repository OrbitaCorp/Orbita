import { Module } from '@nestjs/common';
import { ContactosController, StorefrontContactosController } from './contactos.controller';
import { ContactosService } from './contactos.service';

@Module({
  controllers: [ContactosController, StorefrontContactosController],
  providers: [ContactosService],
})
export class ContactosModule {}
