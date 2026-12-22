import { BadRequestException } from '@nestjs/common';
import type { Institution, InstitutionType } from '../institutions/institutions.store';
import { requiredText } from '../micros/input';
import type { Accreditation } from '../micros/models';
import type { AcademicRecord } from './academic.gateway';

export function registrationEmail(value: unknown): string {
  const email = requiredText(value, 'El correo electrónico', 5, 254).toLowerCase();
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email) ||
    email.split('@')[0].length > 64) {
    throw new BadRequestException('Ingresa un correo electrónico válido.');
  }
  return email;
}

/** Con CI en ambos lados deben coincidir; si falta alguno se valida solo con el código. */
const sameDocument = (document: string | null, ci?: string) =>
  !document || !ci || document.toUpperCase() === ci.toUpperCase();

type Codes = Pick<Accreditation, 'code' | 'institutionalCode'>;

/** Patrón Strategy: las reglas que cambian entre colegio y universidad. */
export interface AccreditationStrategy {
  readonly institutionType: InstitutionType;
  readonly level: 'secundario' | 'universitario';
  /** Valida y normaliza los datos de la solicitud. */
  codes(body: Record<string, unknown>, institution: Institution): Codes;
  /** El código por el que se pregunta a la institución. */
  studentCode(codes: Codes): string;
  /** ¿El registro de la institución respalda la solicitud? */
  matches(record: AcademicRecord, codes: Codes, ci?: string): boolean;
  /** Motivo por el que control todavía no puede aprobar. */
  approvalBlocker(item: Accreditation): string | undefined;
}

class SchoolAccreditationStrategy implements AccreditationStrategy {
  readonly institutionType = 'colegio';
  readonly level = 'secundario';

  codes(body: Record<string, unknown>) {
    const code = requiredText(body.code, 'El código RUDE', 8, 20);
    if (!/^[A-Za-z0-9]{8,20}$/.test(code)) {
      throw new BadRequestException('El código RUDE debe tener entre 8 y 20 caracteres alfanuméricos.');
    }
    return { code, institutionalCode: undefined };
  }

  studentCode({ code }: Codes) {
    return code.toUpperCase();
  }

  // ACTIVE = inscrito en la gestión actual.
  matches(record: AcademicRecord, _codes: Codes, ci?: string) {
    return record.status === 'ACTIVE' && sameDocument(record.document, ci);
  }

  approvalBlocker() {
    return undefined;
  }
}

class UniversityAccreditationStrategy implements AccreditationStrategy {
  readonly institutionType = 'universidad';
  readonly level = 'universitario';

  codes(body: Record<string, unknown>, institution: Institution) {
    const code = registrationEmail(body.code);
    if (!institution.emailDomain ||
      ![institution.emailDomain, ...institution.extraDomains].includes(code.split('@')[1])) {
      throw new BadRequestException(institution.emailDomain
        ? `Usa tu correo institucional @${institution.emailDomain}.`
        : 'La universidad seleccionada no tiene un dominio de correo configurado.');
    }
    return { code, institutionalCode: requiredText(body.institutionalCode, 'El código institucional', 1, 70) };
  }

  // La matrícula; las que son un correo van en minúsculas.
  studentCode({ institutionalCode = '' }: Codes) {
    return institutionalCode.includes('@') ? institutionalCode.toLowerCase() : institutionalCode.toUpperCase();
  }

  // Que el correo figure en la institución no prueba que sea suyo: eso lo confirma el código por correo.
  matches(record: AcademicRecord, { code }: Codes, ci?: string) {
    return record.status === 'ACTIVE' && record.email?.toLowerCase() === code.toLowerCase() &&
      sameDocument(record.document, ci);
  }

  approvalBlocker(item: Accreditation) {
    return item.emailVerified ? undefined : 'Primero debe confirmarse el correo institucional.';
  }
}

const STRATEGIES: Record<Accreditation['type'], AccreditationStrategy> = {
  escolar: new SchoolAccreditationStrategy(),
  universitario: new UniversityAccreditationStrategy(),
};

export const strategyFor = (type: Accreditation['type']): AccreditationStrategy => STRATEGIES[type];
