import { Injectable, Optional } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { MemoryService } from '../micros/memory.service';
import type { AuditEntry, Profile } from '../micros/models';
import { Journal } from './journal';

/** Permite saber si la petición en curso ya dejó su propio registro. */
export const auditScope = new AsyncLocalStorage<{ logged: boolean }>();

@Injectable()
export class AuditService {
  constructor(private readonly memory: MemoryService, @Optional() private readonly journal?: Journal) {}

  log(
    actor: Pick<Profile, 'userId' | 'role'>,
    action: string,
    target: string,
    result: AuditEntry['result'],
    detail: string,
  ): AuditEntry {
    const entry: AuditEntry = {
      id: this.memory.nextId('AUD'),
      at: Date.now(),
      actorId: actor.userId,
      actorRole: actor.role,
      action,
      target,
      result,
      detail,
    };
    const scope = auditScope.getStore();
    if (scope) scope.logged = true;
    this.memory.audit.push(entry);
    this.journal?.audit(entry);
    this.memory.events.emit();
    return structuredClone(entry);
  }
}
