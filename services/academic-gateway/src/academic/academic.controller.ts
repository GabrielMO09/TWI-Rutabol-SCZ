import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AcademicService } from './academic.service';
import { ApiKeyGuard } from './api-key.guard';

@Controller('api/academic')
@UseGuards(ApiKeyGuard)
export class AcademicController {
  constructor(private readonly academic: AcademicService) {}

  @Get('students')
  students() {
    return this.academic.students();
  }

  // POST y no GET: el codigo o el documento no quedan en URLs ni en logs de acceso.
  @Post('verify')
  @HttpCode(200)
  verify(@Body() body: unknown) {
    return this.academic.verify(body);
  }
}
