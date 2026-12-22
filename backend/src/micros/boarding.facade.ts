import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { changeOccupancy } from '../ops/occupancy';
import { AccreditationService } from '../shared/accreditation.service';
import { AuditService } from '../shared/audit.service';
import { NotificationsService } from '../shared/notifications.service';
import { fareStrategy } from '../shared/fare.strategies';
import { FaresService } from '../shared/fares.service';
import { WalletService } from '../shared/wallet.service';
import { idempotencyKey, maskCode, objectBody, text } from './input';
import { MemoryService } from './memory.service';
import type { Bus, Profile, Ticket } from './models';

/**
 * Patrón Facade del abordaje: acreditación, tarifa, disponibilidad, aforo, saldo, ticket y
 * solicitud al chofer, y devolución si el chofer lo rechaza.
 */
@Injectable()
export class BoardingFacade {
  constructor(
    private readonly memory: MemoryService,
    private readonly auth: AuthService,
    private readonly fares: FaresService,
    private readonly wallet: WalletService,
    private readonly accreditation: AccreditationService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  bus(id: string): Bus {
    const bus = this.memory.buses.find((item) => item.id === id);
    if (!bus) throw new NotFoundException(`No se encontró el micro con id ${id}.`);
    return bus;
  }

  available(bus: Bus): void {
    this.memory.refreshBus(bus);
    if (!bus.active || !bus.onDuty || bus.stale || bus.status !== 'activo' ||
      !this.memory.lines.some((line) => line.id === bus.line && line.active)) {
      throw new BadRequestException('La unidad no está disponible.');
    }
  }

  board(input: unknown, authorization?: string): Promise<Ticket> {
    return this.wallet.exclusive(() => this.pay(input, authorization));
  }

  private async pay(input: unknown, authorization?: string): Promise<Ticket> {
    const profile = this.auth.requirePassenger(authorization);
    const body = objectBody(input);
    const key = idempotencyKey(body.idempotencyKey);
    const existing = this.memory.tickets.find((ticket) =>
      ticket.idempotencyKey === key &&
      this.memory.ticketOwners.get(ticket.id) === profile.userId,
    );
    if (existing) return { ...existing };
    const bus = this.bus(text(body.busId));
    const transferred = this.memory.tickets.find((ticket) =>
      this.memory.ticketOwners.get(ticket.id) === profile.userId &&
      ticket.status === 'pase-temporal' && ticket.transferredTo === bus.id &&
      this.memory.passes.some((pass) =>
        pass.code === ticket.passCode && pass.expires > Date.now(),
      ),
    );
    if (transferred) return { ...transferred };
    this.available(bus);
    if (bus.occupancy + this.memory.pendingSeats(bus.id) >= bus.max) {
      throw new BadRequestException('La unidad está llena. Elige otro micro.');
    }
    const category = profile.fareCategory ?? 'general';
    const fare = fareStrategy(category, this.fares).price();
    const id = this.memory.nextId('T');
    const ticket: Ticket = {
      id, busId: bus.id, line: bus.line, internal: bus.internal,
      fare, category, fareReason: this.accreditation.fareReason(profile.userId),
      method: 'Credicard', at: Date.now(), status: 'pagado',
      receiptNo: this.memory.nextReceipt(), idempotencyKey: key,
    };
    // El asiento queda reservado mientras se guarda: nadie más puede ocuparlo entretanto.
    const release = this.memory.holdSeat(bus.id);
    try {
      await this.wallet.debitFare(profile.userId, fare, id, ticket);
    } finally {
      release();
    }
    this.memory.tickets.push(ticket);
    this.memory.ticketOwners.set(ticket.id, profile.userId);
    this.memory.reqs.push({
      id: this.memory.nextId('REQ'), busId: bus.id, ticketId: ticket.id,
      userId: profile.userId, name: profile.name, category,
      code: maskCode(profile.code ?? ''), photo: profile.photo, fare: ticket.fare,
    });
    this.memory.events.emit();
    return { ...ticket };
  }

  decide(id: string, input: unknown, authorization?: string): Promise<{ ok: true }> {
    return this.wallet.exclusive(() => this.settleRequest(id, input, authorization));
  }

  private async settleRequest(id: string, input: unknown, authorization?: string): Promise<{ ok: true }> {
    const actor = this.auth.requireDriver(authorization);
    const req = this.memory.reqs.find((item) => item.id === id);
    if (!req) throw new NotFoundException('Solicitud de abordaje no encontrada.');
    this.auth.requireDriver(authorization, req.busId);
    const bus = this.bus(req.busId);
    const body = objectBody(input);
    if (typeof body.accept !== 'boolean') {
      throw new BadRequestException('La decisión debe ser un booleano.');
    }
    if (body.accept) {
      this.available(bus);
      if (bus.occupancy >= bus.max) {
        throw new BadRequestException('Unidad llena: admisión bloqueada.');
      }
      changeOccupancy(this.memory, bus, bus.occupancy + 1, 'subida', actor.userId, req.id);
    }
    const ticket = this.memory.tickets.find((item) => item.id === req.ticketId);
    if (ticket && !body.accept) await this.reject(actor, ticket);
    else if (ticket) ticket.status = 'abordado';
    // Un trasbordo pudo retirar la solicitud mientras se guardaba la devolución.
    const index = this.memory.reqs.indexOf(req);
    if (index >= 0) this.memory.reqs.splice(index, 1);
    this.memory.events.emit();
    return { ok: true };
  }

  /** Lo pagado con Credicard se devuelve junto con el rechazo; si no se puede guardar, no hay rechazo. */
  private async reject(actor: Profile, ticket: Ticket): Promise<void> {
    const owner = this.memory.ticketOwners.get(ticket.id);
    const refund = ticket.method === 'Credicard' && owner;
    if (refund) await this.wallet.refundFare(owner, { ...ticket, status: 'rechazado' });
    ticket.status = 'rechazado';
    this.audit.log(actor, 'abordaje.rechazar', ticket.id, 'ok',
      refund ? `Devolución de Bs ${ticket.fare.toFixed(2)}.` : 'Sin devolución.');
    if (refund) {
      this.notifications.push(owner, 'devolucion', 'Abordaje rechazado',
        `El chofer rechazó tu abordaje. Se devolvieron Bs ${ticket.fare.toFixed(2)} a tu Credicard.`);
    }
  }
}
