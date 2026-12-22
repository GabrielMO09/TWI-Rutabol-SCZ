import type { Position } from '../micros/models';
import type { Stop } from '../stops/stops.store';

export interface RegistryLine { id: string; name: string; active: boolean; waypoints: Position[] }
export interface RegistryUnit { line: string; internal: string; plate: string; max: number; active: boolean }
export interface Catalog { lines: RegistryLine[]; units: RegistryUnit[]; stops: Stop[] }

/** Registro oficial de transporte. Los identificadores compartidos son el número de línea y el interno. */
export abstract class TransportRegistry {
  abstract catalog(): Promise<Catalog>;
  abstract saveLine(line: RegistryLine): Promise<void>;
  abstract saveUnit(unit: RegistryUnit): Promise<void>;
  /** Reemplaza las paradas de las líneas indicadas. */
  abstract saveStops(lines: Record<string, Stop[]>): Promise<void>;
}
