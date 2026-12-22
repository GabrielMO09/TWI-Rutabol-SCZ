import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from './api-key.guard';
import { StudentsService } from './students.service';

@Controller('api/students')
@UseGuards(ApiKeyGuard)
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  // Solo consulta, para el panel del Centro de Control. shortcut: sin paginar, paginar si una institucion pasa de miles.
  @Get()
  list() {
    return this.students.list();
  }

  // POST y no GET: la matricula o el documento no quedan en URLs ni en logs de acceso.
  @Post('lookup')
  @HttpCode(200)
  lookup(@Body() body: unknown) {
    return this.students.lookup(body);
  }
}
