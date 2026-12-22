import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InstitutionsService } from '../institutions/institutions.service';
import type { Accreditation, Profile } from '../micros/models';
import { AcademicGateway, gatewayId } from './academic.gateway';
import type { NewAccount } from './accreditation.repository';
import { AccreditationService } from './accreditation.service';
import type { RequestFields } from './accreditation.service';
import { strategyFor } from './accreditation.strategies';
import { AuditService } from './audit.service';
import { NotificationsService } from './notifications.service';

export const NOT_ENROLLED =
  'No encontramos tus datos vigentes en el registro académico de la institución. Revisa tu código y vuelve a intentar.';
export const UNVERIFIED_NOTE = 'No se pudo verificar con la institución.';

/** `note` presente = la solicitud queda pendiente sin verificar, para que la revise control. */
export type Outcome = { note?: string };

/**
 * Patrón Facade: una sola entrada para solicitar una acreditación. Coordina catálogo, gateway,
 * estrategia, repositorio (a través de AccreditationService), auditoría y notificaciones.
 */
@Injectable()
export class AccreditationFacade {
  constructor(
    private readonly accreditation: AccreditationService,
    private readonly institutions: InstitutionsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly gateway?: AcademicGateway,
  ) {}

  /** Solicitud de una cuenta existente. */
  async request(userId: string, input: unknown) {
    const fields = this.accreditation.prepare(userId, input);
    const profile = this.accreditation.profile(userId);
    return this.start(profile, fields, await this.verify(fields, profile.ci));
  }

  /** Comprueba con la institución. Lanza 400 si responde que no es un estudiante vigente. */
  async verify(fields: RequestFields, ci?: string): Promise<Outcome> {
    const institution = this.institutions.resolve(fields.institutionId, strategyFor(fields.type).institutionType);
    const strategy = strategyFor(fields.type);
    const provider = gatewayId(institution);
    if (!this.gateway || !provider) {
      const key = fields.type === 'escolar' ? fields.code : fields.code.toLowerCase();
      const found = await this.institutions.enrolled(institution.id, strategy.level, key, fields.institutionalCode);
      if (!found) throw new BadRequestException(NOT_ENROLLED);
      return {};
    }
    const studentCode = strategy.studentCode(fields);
    // Un código que el gateway no admite no puede existir en la institución.
    if (!/^[A-Za-z0-9@._-]{3,30}$/.test(studentCode)) throw new BadRequestException(NOT_ENROLLED);
    const answer = await this.gateway.verify(provider, studentCode);
    if (answer.result === 'FOUND' && strategy.matches(answer.record, fields, ci)) return {};
    if (answer.result === 'FOUND' || answer.result === 'NOT_FOUND') throw new BadRequestException(NOT_ENROLLED);
    return { note: UNVERIFIED_NOTE };
  }

  /** Crea la solicitud ya verificada (o marcada como no verificada). */
  async start(profile: Profile, fields: RequestFields, outcome: Outcome, account?: NewAccount):
  Promise<{ accreditation: Accreditation; devCode?: string }> {
    const result = await this.accreditation.startRequest(profile.userId, fields, account, outcome.note);
    if (outcome.note) {
      this.audit.log(profile, 'acreditacion.verificar', result.accreditation.id, 'error', outcome.note);
      this.notifications.push(profile.userId, 'acreditacion', 'Acreditación pendiente de revisión',
        `${outcome.note} El Centro de Control revisará tu solicitud; mientras tanto pagas la tarifa general.`);
    }
    return result;
  }
}
