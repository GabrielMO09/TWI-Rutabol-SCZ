import { BadRequestException } from '@nestjs/common';

export interface Line { id: string; name: string; active: boolean; waypoints: [number, number][] }
export interface Unit { line: string; internal: string; plate: string; max: number; active: boolean }
export interface Stop {
  id: string; line: string; name: string; reference: string;
  lat: number; lng: number; order: number; active: boolean;
}

function check(ok: unknown, field: string): void {
  if (!ok) throw new BadRequestException(`Campo inválido: ${field}.`);
}
const object = (value: unknown): Record<string, unknown> => {
  check(typeof value === 'object' && value !== null && !Array.isArray(value), 'cuerpo');
  return value as Record<string, unknown>;
};
const text = (value: unknown, field: string, max: number, min = 1) => {
  check(typeof value === 'string' && value.length >= min && value.length <= max, field);
  return value as string;
};
export const identifier = (value: unknown, field: string, max = 30) => {
  check(typeof value === 'string' && value.length <= max && /^[A-Za-z0-9]+$/.test(value), field);
  return value as string;
};
const flag = (value: unknown, field: string) => {
  check(typeof value === 'boolean', field);
  return value as boolean;
};
const integer = (value: unknown, field: string) => {
  check(Number.isInteger(value) && (value as number) > 0 && (value as number) <= 2147483647, field);
  return value as number;
};
const coordinate = (value: unknown, field: string, limit: number) => {
  check(typeof value === 'number' && Math.abs(value) <= limit, field);
  return value as number;
};

export function lineBody(id: string, input: unknown): Line {
  const body = object(input);
  check(Array.isArray(body.waypoints) && body.waypoints.length <= 2000, 'waypoints');
  return {
    id: identifier(id, 'línea'),
    name: text(body.name, 'name', 120),
    active: flag(body.active, 'active'),
    waypoints: (body.waypoints as unknown[]).map((point) => {
      check(Array.isArray(point) && point.length === 2, 'waypoints');
      const [lat, lng] = point as unknown[];
      return [coordinate(lat, 'latitud', 90), coordinate(lng, 'longitud', 180)];
    }),
  };
}

export function unitBody(line: string, internal: string, input: unknown): Unit {
  const body = object(input);
  return {
    line: identifier(line, 'línea'),
    internal: identifier(internal, 'interno', 35),
    plate: text(body.plate, 'plate', 20, 3),
    max: integer(body.max, 'max'),
    active: flag(body.active, 'active'),
  };
}

export function stopsBody(input: unknown): Record<string, Stop[]> {
  const lines = object(object(input).lines);
  check(Object.keys(lines).length > 0, 'lines');
  return Object.fromEntries(Object.entries(lines).map(([line, stops]) => {
    check(Array.isArray(stops) && stops.length <= 500, 'paradas');
    return [identifier(line, 'línea'), (stops as unknown[]).map((item) => {
      const stop = object(item);
      return {
        id: text(stop.id, 'id', 60), line, name: text(stop.name, 'name', 160),
        reference: text(stop.reference, 'reference', 250, 0),
        lat: coordinate(stop.lat, 'lat', 90), lng: coordinate(stop.lng, 'lng', 180),
        order: integer(stop.order, 'order'), active: flag(stop.active, 'active'),
      };
    })];
  }));
}
