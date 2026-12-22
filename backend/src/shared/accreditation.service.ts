import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InstitutionsService } from '../institutions/institutions.service';
import { MemoryService } from '../micros/memory.service';
import type { Accreditation, Profile } from '../micros/models';
import { objectBody, requiredText, text } from '../micros/input';
import { AuditService } from './audit.service';
import { NotificationsService } from './notifications.service';
import { ACCOUNT_CONFLICT, AccreditationRepository } from './accreditation.repository';
import type { NewAccount } from './accreditation.repository';
import { registrationEmail, strategyFor } from './accreditation.strategies';
import { exposeDevCode, matchesCode, randomCode } from './security';

export { ACCOUNT_CONFLICT };

export { registrationEmail };

export type RequestFields = Pick<Accreditation, 'type' | 'institution' | 'institutionId' | 'code' | 'institutionalCode'>;

@Injectable()
export class AccreditationService {
  constructor(
    private readonly memory: MemoryService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly institutions: InstitutionsService,
    // Sin repositorio (modo legacy) guarda la sincronización de PersistenceService.
    // @Inject explícito: con "| null" TypeScript emite Object y Nest no encontraría el proveedor.
    @Optional() @Inject(AccreditationRepository) private readonly repository?: AccreditationRepository | null,
  ) {}

  prepareRequest(type: Accreditation['type'], input: unknown, exceptUserId?: string): RequestFields {
    const body = objectBody(input);
    const institution = this.institutions.resolve(
      body.institution, strategyFor(type).institutionType,
    );
    const { code, institutionalCode } = strategyFor(type).codes(body, institution);

    const normalized = code.toLowerCase();
    if (
      [...this.memory.users.values()].some(({ profile }) =>
        profile.userId !== exceptUserId &&
        (profile.code?.toLowerCase() === normalized ||
          profile.userId.toLowerCase() === normalized ||
          profile.email?.toLowerCase() === normalized),
      ) ||
      this.memory.accreditations.some((item) =>
        item.userId !== exceptUserId &&
        (item.code.toLowerCase() === normalized ||
          (institutionalCode !== undefined &&
            item.institutionId === institution.id &&
            (item.institutionalCode ?? item.code) === institutionalCode)),
      )
    ) {
      throw new ConflictException(ACCOUNT_CONFLICT);
    }

    return {
      type, institution: institution.name, institutionId: institution.id, code, institutionalCode,
    };
  }

  effective(item: Accreditation): Accreditation {
    const result = { ...item };
    if (result.validUntil !== undefined && result.validUntil <= Date.now()) {
      result.status = 'vencida';
    }
    return result;
  }

  get(userId: string): Accreditation | null {
    const item = this.memory.accreditations.find((entry) => entry.userId === userId);
    return item ? this.effective(item) : null;
  }

  profile(userId: string): Profile {
    const user = this.memory.users.get(userId);
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    const profile = { ...user.profile };
    if (profile.role === 'pasajero') {
      const accreditation = this.get(userId);
      if (accreditation) profile.accreditation = accreditation;
      profile.fareCategory =
        accreditation?.status === 'aprobada' &&
        (accreditation.validUntil ?? 0) > Date.now()
          ? accreditation.type
          : 'general';
    }
    return profile;
  }

  fareReason(userId: string): string {
    const profile = this.profile(userId);
    if (profile.fareCategory === 'escolar') return 'Tarifa escolar vigente';
    if (profile.fareCategory === 'universitario') return 'Tarifa universitaria vigente';
    if (profile.accreditation) {
      return `Acreditación ${profile.accreditation.status}: tarifa general`;
    }
    return 'Tarifa general';
  }

  /** Valida la solicitud de un usuario existente (sin crearla ni consultar el registro académico). */
  prepare(userId: string, input: unknown): RequestFields {
    const user = this.memory.users.get(userId);
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    const type = user.profile.category;
    if (type !== 'escolar' && type !== 'universitario') {
      throw new BadRequestException('Tu categoría no requiere acreditación.');
    }
    return this.prepareRequest(type, input, userId);
  }

  async request(userId: string, input: unknown) {
    return this.startRequest(userId, this.prepare(userId, input));
  }

  /** `account` es la cuenta nueva que debe guardarse junto con la solicitud. */
  async startRequest(userId: string, fields: RequestFields, account?: NewAccount, note?: string): Promise<{
    accreditation: Accreditation;
    devCode?: string;
  }> {
    const accreditation: Accreditation = {
      ...fields,
      id: this.memory.nextId('AC'),
      userId,
      status: 'pendiente',
      emailVerified: fields.type === 'escolar',
      requestedAt: Date.now(),
      ...(note ? { note } : {}),
    };
    // Primero la base: si falla, la memoria no cambia y la petición responde error.
    await this.repository?.create(accreditation, account);
    const index = this.memory.accreditations.findIndex((item) => item.userId === userId);
    if (index >= 0) this.memory.accreditations.splice(index, 1, accreditation);
    else this.memory.accreditations.push(accreditation);
    this.memory.emailCodes.delete(userId);
    let devCode: string | undefined;
    if (fields.type === 'universitario') {
      devCode = randomCode();
      this.memory.emailCodes.set(userId, {
        code: devCode,
        expiresAt: Date.now() + 15 * 60000,
        attempts: 0,
      });
    }
    this.memory.events.emit();
    return { accreditation: { ...accreditation }, ...(devCode && exposeDevCode() ? { devCode } : {}) };
  }

  async confirmEmail(userId: string, input: unknown): Promise<Accreditation> {
    const body = objectBody(input);
    const item = this.memory.accreditations.find((entry) => entry.userId === userId);
    const saved = this.memory.emailCodes.get(userId);
    if (!item || item.type !== 'universitario' || !saved || saved.expiresAt <= Date.now()) {
      throw new BadRequestException('El código de confirmación no es válido o expiró.');
    }
    if (!matchesCode(saved.code, text(body.code))) {
      saved.attempts += 1;
      if (saved.attempts >= 5) this.memory.emailCodes.delete(userId);
      throw new BadRequestException('El código de confirmación no es válido o expiró.');
    }
    await this.save(item, { emailVerified: true });
    this.memory.emailCodes.delete(userId);
    this.memory.events.emit();
    return this.effective(item);
  }

  private async save(item: Accreditation, changes: Partial<Accreditation>): Promise<void> {
    await this.repository?.update({ ...item, ...changes }, { status: item.status, emailVerified: item.emailVerified });
    Object.assign(item, changes);
  }

  list(status?: string): Accreditation[] {
    const allowed = ['pendiente', 'aprobada', 'observada', 'rechazada', 'vencida'];
    if (status && !allowed.includes(status)) {
      throw new BadRequestException('Estado de acreditación inválido.');
    }
    return this.memory.accreditations
      .map((item) => this.effective(item))
      .filter((item) => !status || item.status === status);
  }

  async decision(actor: Profile, id: string, input: unknown): Promise<Accreditation> {
    try {
      const item = this.memory.accreditations.find((entry) => entry.id === id);
      if (!item) throw new NotFoundException('Acreditación no encontrada.');
      const body = objectBody(input);
      const status = body.status;
      if (status !== 'aprobada' && status !== 'observada' && status !== 'rechazada') {
        throw new BadRequestException('La decisión no es válida.');
      }
      const blocker = status === 'aprobada' ? strategyFor(item.type).approvalBlocker(item) : undefined;
      if (blocker) throw new BadRequestException(blocker);
      const note = body.note === undefined
        ? undefined
        : requiredText(body.note, 'La observación', 1, 1000);
      await this.save(item, {
        status, note, decidedAt: Date.now(),
        validUntil: status === 'aprobada' ? Date.now() + 180 * 86400000 : undefined,
      });
      this.audit.log(actor, 'acreditacion.decidir', id, 'ok', `${status}. ${note ?? ''}`);
      this.notifications.push(
        item.userId,
        'acreditacion',
        'Acreditación actualizada',
        `Tu acreditación fue ${status}.${note ? ` ${note}` : ''}`,
      );
      return this.effective(item);
    } catch (error) {
      this.audit.log(
        actor, 'acreditacion.decidir', id, 'error',
        error instanceof Error ? error.message : 'Solicitud inválida.',
      );
      throw error;
    }
  }
}
