/** Patron Adapter: cada contrato nativo se traduce al registro unificado. */
import type { AcademicQuery, AcademicRecord } from './academic.types';
import { flag, HttpAdapter, integer, InvalidResponse, optionalText, text } from './http.adapter';
import type { Native } from './http.adapter';

type Status = AcademicRecord['status'];

/** Un estado que no conocemos no se da por bueno. */
const status = (map: Record<string, Status>, value: string): Status =>
  Object.hasOwn(map, value) ? map[value] : 'UNKNOWN';

const university = (institutionId: string, fields: {
  studentCode: string; document: string; fullName: string; email: string; level: number; status: Status;
}): AcademicRecord => ({
  institutionId, institutionType: 'UNIVERSITY', studentCode: fields.studentCode, document: fields.document,
  fullName: fields.fullName, email: fields.email, rude: null, academicLevel: String(fields.level),
  academicYear: null, status: fields.status,
});

const school = (institutionId: string, fields: {
  code: string; document: string | null; fullName: string; level: string; year: number; current: boolean;
}): AcademicRecord => ({
  institutionId, institutionType: 'SCHOOL', studentCode: fields.code, document: fields.document,
  fullName: fields.fullName, email: null, rude: fields.code, academicLevel: fields.level,
  academicYear: fields.year, status: fields.current ? 'ACTIVE' : 'INACTIVE', // gestion vencida = INACTIVE
});

export class UpdsAdapter extends HttpAdapter {
  protected request({ studentCode, document }: AcademicQuery) {
    return studentCode ? { matricula: studentCode } : { documento: document };
  }

  protected record(d: Native) {
    return university('upds', {
      studentCode: text(d, 'matricula'), document: text(d, 'documento'),
      fullName: `${text(d, 'nombres')} ${text(d, 'apellidos')}`, email: text(d, 'correo'),
      level: integer(d, 'semestre'),
      status: status({ activo: 'ACTIVE', inactivo: 'INACTIVE', graduado: 'GRADUATED' }, text(d, 'estado')),
    });
  }
}

export class UtepsaAdapter extends HttpAdapter {
  protected request({ studentCode, document }: AcademicQuery) {
    return studentCode ? { student_code: studentCode } : { identity_number: document };
  }

  protected record(d: Native) {
    return university('utepsa', {
      studentCode: text(d, 'student_code'), document: text(d, 'identity_number'),
      fullName: `${text(d, 'first_name')} ${text(d, 'last_name')}`, email: text(d, 'institutional_email'),
      level: integer(d, 'academic_level'),
      status: status({ active: 'ACTIVE', inactive: 'INACTIVE', graduated: 'GRADUATED' }, text(d, 'academic_status')),
    });
  }
}

export class NurAdapter extends HttpAdapter {
  protected request({ studentCode, document }: AcademicQuery) {
    return studentCode ? { StudentId: studentCode } : { DocumentNumber: document };
  }

  protected record(d: Native) {
    return university('nur', {
      studentCode: text(d, 'StudentId'), document: text(d, 'DocumentNumber'),
      fullName: `${text(d, 'GivenName')} ${text(d, 'FamilyName')}`, email: text(d, 'Email'),
      level: integer(d, 'Semester'),
      status: status({ Enrolled: 'ACTIVE', Withdrawn: 'INACTIVE', Graduated: 'GRADUATED' }, text(d, 'EnrollmentStatus')),
    });
  }
}

export class LaSalleAdapter extends HttpAdapter {
  protected request({ studentCode, document }: AcademicQuery) {
    return { rude: studentCode, ci: document };
  }

  protected record(d: Native) {
    return school('lasalle', {
      code: text(d, 'rude'), document: optionalText(d, 'ci'),
      fullName: `${text(d, 'nombre')} ${text(d, 'apellido')}`,
      level: `${text(d, 'curso')} ${text(d, 'nivel')}`, year: integer(d, 'gestion'), current: flag(d, 'vigente'),
    });
  }
}

export class DomingoSavioAdapter extends HttpAdapter {
  protected request({ studentCode, document }: AcademicQuery) {
    return { registration_code: studentCode, document };
  }

  protected record(d: Native) {
    const level = { primary: 'primaria', secondary: 'secundaria' }[text(d, 'education_level')];
    if (!level) throw new InvalidResponse('education_level');
    return school('dsavio', {
      code: text(d, 'registration_code'), document: optionalText(d, 'document'), fullName: text(d, 'full_name'),
      level: `${text(d, 'grade')} ${level}`, year: integer(d, 'school_year'), current: flag(d, 'is_current'),
    });
  }
}

export class AdventistaAdapter extends HttpAdapter {
  protected request({ studentCode, document }: AcademicQuery) {
    return { RudeCode: studentCode, IdentityDocument: document };
  }

  protected record(d: Native) {
    return school('adventista', {
      code: text(d, 'RudeCode'), document: optionalText(d, 'IdentityDocument'), fullName: text(d, 'FullName'),
      level: text(d, 'GradeLevel'), year: integer(d, 'AcademicYear'), current: flag(d, 'IsCurrent'),
    });
  }
}
