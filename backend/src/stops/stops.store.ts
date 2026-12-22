import { Injectable, Optional } from '@nestjs/common';
import { TransportRegistry } from '../transport/transport.registry';

export interface Stop {
  id: string;
  line: string;
  name: string;
  reference: string;
  lat: number;
  lng: number;
  order: number;
  active: boolean;
}

@Injectable()
export class StopsStore {
  readonly stops = new Map<string, Stop>();
  private readonly saved = new Map<string, string>();

  constructor(@Optional() private readonly registry?: TransportRegistry) {}

  /** Las paradas viven en el registro de transporte. */
  async hydrate() {
    if (!this.registry) return;
    const { stops } = await this.registry.catalog();
    this.stops.clear();
    this.saved.clear();
    for (const stop of stops) this.stops.set(stop.id, stop);
    for (const [line, group] of this.byLine(this.stops)) this.saved.set(line, JSON.stringify(group));
  }

  run() {
    return this.flush(this.stops);
  }

  /** Cambios de control: primero en el registro y solo entonces en memoria. */
  async put(stop: Stop) {
    await this.flush(new Map(this.stops).set(stop.id, stop));
    this.stops.set(stop.id, stop);
  }

  async delete(id: string) {
    const next = new Map(this.stops);
    next.delete(id);
    await this.flush(next);
    this.stops.delete(id);
  }

  /** Guarda las líneas cuyas paradas difieren de lo último guardado. */
  private async flush(stops: Map<string, Stop>) {
    if (!this.registry) return;
    const groups = this.byLine(stops);
    const lines = new Set([...groups.keys(), ...this.saved.keys()]);
    const changes = [...lines].flatMap((line) => {
      const group = groups.get(line) ?? [];
      const print = JSON.stringify(group);
      return print === this.saved.get(line) ? [] : [{ line, group, print }];
    });
    if (!changes.length) return;
    await this.registry.saveStops(Object.fromEntries(changes.map(({ line, group }) => [line, group])));
    for (const { line, group, print } of changes) {
      if (group.length) this.saved.set(line, print);
      else this.saved.delete(line);
    }
  }

  private byLine(stops: Map<string, Stop>): Map<string, Stop[]> {
    const groups = new Map<string, Stop[]>();
    for (const stop of stops.values()) {
      const group = groups.get(stop.line);
      if (group) group.push(stop);
      else groups.set(stop.line, [stop]);
    }
    for (const group of groups.values()) group.sort((a, b) => a.order - b.order);
    return groups;
  }
}
