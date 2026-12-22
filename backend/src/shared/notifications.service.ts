import { Injectable, Optional } from '@nestjs/common';
import { MemoryService } from '../micros/memory.service';
import type { Notification } from '../micros/models';
import { Journal } from './journal';

@Injectable()
export class NotificationsService {
  constructor(private readonly memory: MemoryService, @Optional() private readonly journal?: Journal) {}

  push(userId: string, kind: string, title: string, body: string): Notification {
    const notification: Notification = {
      id: this.memory.nextId('N'),
      at: Date.now(),
      kind,
      title,
      body,
      read: false,
    };
    const items = this.memory.notifications.get(userId) ?? [];
    items.push(notification);
    this.memory.notifications.set(userId, items);
    this.journal?.notify(userId, notification);
    this.memory.events.emit();
    return structuredClone(notification);
  }

  async readAll(userId: string): Promise<{ ok: true }> {
    const items = [...(this.memory.notifications.get(userId) ?? [])];
    await this.journal?.markRead(userId);
    for (const item of items) item.read = true;
    this.memory.events.emit();
    return { ok: true };
  }
}
