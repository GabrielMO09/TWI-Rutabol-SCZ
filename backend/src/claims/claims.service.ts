import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { MemoryService } from '../micros/memory.service';
import type { Claim, Profile } from '../micros/models';
import { imageData, money, objectBody, requiredText } from '../micros/input';
import { WalletService } from '../shared/wallet.service';
import { AuditService } from '../shared/audit.service';
import { NotificationsService } from '../shared/notifications.service';
import { ClaimRepository } from '../shared/claim.repository';
import { serial } from '../shared/serial';

@Injectable()
export class ClaimsService {
  private readonly queue = serial();

  constructor(
    private readonly memory: MemoryService,
    private readonly wallet: WalletService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly repository?: ClaimRepository,
  ) {}

  create(actor: Profile, input: unknown): Promise<Claim> {
    return this.queue(() => this.add(actor, input));
  }

  update(actor: Profile, id: string, input: unknown): Promise<Claim> {
    return this.queue(() => this.change(actor, id, input));
  }

  private async add(actor: Profile, input: unknown): Promise<Claim> {
    const body = objectBody(input);
    const openClaims = this.memory.claims.filter((claim) =>
      claim.userId === actor.userId &&
      (claim.status === 'recibido' || claim.status === 'en-revision'),
    );
    if (openClaims.length >= 5) {
      throw new BadRequestException('Ya tienes 5 reclamos abiertos. Espera su resolución.');
    }
    const line = requiredText(body.line, 'La línea', 1, 30);
    const internal = requiredText(body.internal, 'El interno', 1, 30);
    if (!this.memory.buses.some((bus) => bus.line === line && bus.internal === internal)) {
      throw new BadRequestException('La línea y el interno no corresponden a una unidad.');
    }
    if (typeof body.tripAt !== 'number' || !Number.isFinite(body.tripAt) ||
      body.tripAt < 0 || body.tripAt > Date.now()) {
      throw new BadRequestException('La fecha del viaje debe estar en milisegundos y no ser futura.');
    }
    const description = requiredText(body.description, 'La descripción', 10, 5000);
    let evidence: string | undefined;
    if (body.evidence !== undefined) {
      const value = body.evidence;
      evidence = typeof value === 'string' && /^data:/i.test(value.trimStart())
        ? imageData(value, 'La evidencia', 1_400_000)
        : requiredText(value, 'La evidencia', 1, 1000);
    }
    const ticketId = body.ticketId === undefined
      ? undefined : requiredText(body.ticketId, 'El ticket', 1, 100);
    if (ticketId) {
      const ticket = this.memory.tickets.find((item) => item.id === ticketId);
      if (!ticket || this.memory.ticketOwners.get(ticketId) !== actor.userId ||
        (ticket.busId !== `${line}-${internal}` &&
          ticket.transferredTo !== `${line}-${internal}`)) {
        throw new BadRequestException('El ticket no corresponde al usuario o a la unidad.');
      }
    }
    const now = Date.now();
    const claim: Claim = {
      id: this.memory.nextId('CL'), userId: actor.userId, name: actor.name,
      line, internal, tripAt: body.tripAt, description,
      ...(evidence ? { evidence } : {}), ...(ticketId ? { ticketId } : {}),
      status: 'recibido', at: now, updatedAt: now,
      history: [{ at: now, status: 'recibido', by: actor.userId }],
    };
    await this.repository?.save(claim);
    this.memory.claims.push(claim);
    this.memory.events.emit();
    return structuredClone(claim);
  }

  list(userId?: string): Claim[] {
    return structuredClone(this.memory.claims
      .filter((item) => userId === undefined || item.userId === userId)
      .slice().reverse());
  }

  private async change(actor: Profile, id: string, input: unknown): Promise<Claim> {
    try {
      const item = this.memory.claims.find((claim) => claim.id === id);
      if (!item) throw new NotFoundException('Reclamo no encontrado.');
      const body = objectBody(input);
      const status = body.status;
      if (status !== 'recibido' && status !== 'en-revision' &&
        status !== 'resuelto' && status !== 'rechazado') {
        throw new BadRequestException('El estado del reclamo no es válido.');
      }
      const response = body.response === undefined
        ? item.response : requiredText(body.response, 'La respuesta', 1, 3000);
      const refund = body.refund === undefined
        ? item.refund ?? 0 : money(body.refund, 0, 200);
      const previous = item.refund ?? 0;
      if (refund < previous) {
        throw new BadRequestException('No se puede reducir un reembolso ya acreditado.');
      }
      if (item.status === status && item.response === response && refund === previous) {
        return structuredClone(item);
      }
      const at = Date.now();
      const next: Claim = {
        ...item, status, response, refund, updatedAt: at,
        history: [...item.history, { at, status, by: actor.userId, ...(response ? { note: response } : {}) }],
      };
      // A centavos: la base y la billetera deben registrar exactamente el mismo importe.
      const credit = refund > previous
        ? { ref: `reclamo:${id}:${refund}`, amount: Math.round((refund - previous) * 100) / 100 } : undefined;
      if (credit) this.wallet.get(item.userId);
      await this.repository?.save(next, credit);
      if (credit) this.wallet.move(item.userId, credit.amount, 'devolucion', credit.ref);
      Object.assign(item, next);
      this.audit.log(actor, 'reclamo.actualizar', id, 'ok',
        `${status}; devolución acumulada: Bs ${refund.toFixed(2)}. ${response ?? ''}`);
      this.notifications.push(item.userId, 'reclamo', 'Reclamo actualizado',
        `Tu reclamo ${id} está ${status}.${response ? ` ${response}` : ''}` +
        (refund > previous ? ` Se devolvieron Bs ${(refund - previous).toFixed(2)}.` : ''));
      this.memory.events.emit();
      return structuredClone(item);
    } catch (error) {
      this.audit.log(actor, 'reclamo.actualizar', id, 'error',
        error instanceof Error ? error.message : 'Actualización inválida.');
      throw error;
    }
  }
}
