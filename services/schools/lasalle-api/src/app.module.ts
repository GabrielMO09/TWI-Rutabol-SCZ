import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseOptions } from './database';
import { HealthController } from './health.controller';
import { Student } from './students/student.entity';
import { StudentRepository, TypeOrmStudentRepository } from './students/student.repository';
import { StudentsController } from './students/students.controller';
import { StudentsService } from './students/students.service';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: databaseOptions }),
    TypeOrmModule.forFeature([Student]),
  ],
  controllers: [HealthController, StudentsController],
  providers: [StudentsService, { provide: StudentRepository, useClass: TypeOrmStudentRepository }],
})
export class AppModule {}
