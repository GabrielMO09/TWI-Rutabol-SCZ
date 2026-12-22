"use client";

import { useState } from "react";
import { ArrowRightLeft, CheckCircle2, Siren, Ticket } from "lucide-react";
import { ErrorState } from "@/components/pasajero/ui";
import { RADIUS_KM } from "@/lib/data";
import { nearbyBuses, useApp } from "@/lib/store";

export default function Trasbordo() {
  const { profile, world, startEmergency, resolveEmergency, emergencyTransfer, restTransfer } = useApp();
  const [rescueId, setRescueId] = useState("");
  const [outId, setOutId] = useState("");
  const [credit, setCredit] = useState<"descanso" | "saliente">("descanso");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const bus = world.buses.find((b) => b.id === profile?.busId);
  if (!bus) return null;

  const emergency = bus.status === "emergencia";
  const rescuers = nearbyBuses(world.buses, bus.pos, RADIUS_KM, bus.id).filter(
    (n) => n.bus.max - n.bus.occupancy > 0,
  );
  // RF-17: el traspaso solo es válido hacia una unidad de la misma línea.
  const rescueOptions = rescuers.filter((n) => n.bus.line === bus.line);
  const sameLine = world.buses.filter(
    (b) => b.id !== bus.id && b.line === bus.line && b.status === "activo" && b.max - b.occupancy >= bus.occupancy,
  );
  const myPasses = world.passes.filter((p) => p.fromBus === bus.id);
  const myLedger = world.ledger.filter((l) => l.fromBus === bus.id);

  async function run(fn: () => Promise<string | null>, success: string) {
    const err = await fn();
    setError(err);
    setOk(err ? null : success);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 lg:grid lg:max-w-[1280px] lg:grid-cols-2 lg:items-start lg:gap-6">
      <h1 className="sr-only">Trasbordos</h1>
      {error && <div className="lg:col-span-2"><ErrorState message={error} /></div>}
      {ok && (
        <p className="lg:col-span-2 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-(--psj-green-dark)" role="status">
          <CheckCircle2 size={16} />
          {ok}
        </p>
      )}

      <section className="psj-card psj-accent-danger p-4 lg:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Siren size={20} className="text-(--psj-danger)" />
          Trasbordo de emergencia
        </h2>
        <p className="mb-4 mt-1 text-sm text-(--psj-muted-strong)">
          Avisa a las unidades cercanas y genera pases temporales para trasladar a los pasajeros sin cobros duplicados.
        </p>

        {!emergency ? (
          <button className="psj-btn psj-btn-danger psj-btn-lg w-full" onClick={() => run(() => startEmergency(bus.id), "Emergencia activada.")}>
            <Siren size={22} />
            Activar emergencia
          </button>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="rounded-lg bg-(--psj-danger-soft) p-3 text-sm font-medium text-(--psj-danger)">
              Alerta enviada a {rescuers.length} unidades a menos de {RADIUS_KM} km. Pasajeros a bordo: {bus.occupancy}.
            </p>
            <div>
              <label htmlFor="rescue" className="psj-label">Unidad de rescate</label>
              <select id="rescue" className="psj-input" value={rescueId} onChange={(e) => setRescueId(e.target.value)}>
                <option value="">Selecciona una unidad</option>
                {rescueOptions.map(({ bus: b, km }) => (
                  <option key={b.id} value={b.id}>
                    Línea {b.line} / {b.internal} · {km.toFixed(1)} km · {b.max - b.occupancy} libres
                  </option>
                ))}
              </select>
            </div>
            <button
              className="psj-btn psj-btn-primary psj-btn-lg"
              disabled={!rescueId || bus.occupancy === 0}
              onClick={() => run(() => emergencyTransfer(bus.id, rescueId), "Pasajeros trasladados con pases temporales.")}
            >
              <Ticket size={22} />
              Generar pases y trasladar
            </button>
            <button className="psj-btn psj-btn-outline" onClick={() => run(() => resolveEmergency(bus.id), "Emergencia cerrada.")}>
              Cerrar emergencia y volver al servicio
            </button>
          </div>
        )}

        {myPasses.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-2 text-sm font-semibold">Pases temporales ({myPasses.length}), Bs 0.00, válidos 60 min</h3>
            <ul className="flex flex-wrap gap-2">
              {myPasses.map((p) => (
                <li key={p.id} className="psj-pill psj-pill-success font-mono">{p.code}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="psj-card psj-accent-ok p-4 lg:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ArrowRightLeft size={20} className="text-(--psj-green)" />
          Trasbordo por descanso
        </h2>
        <p className="mb-4 mt-1 text-sm text-(--psj-muted-strong)">
          Pasa tus pasajeros a una unidad saliente de la misma línea y registra a quién se acredita el pago.
        </p>
        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="out" className="psj-label">Unidad saliente (Línea {bus.line})</label>
            <select id="out" className="psj-input" value={outId} onChange={(e) => setOutId(e.target.value)}>
              <option value="">Selecciona una unidad</option>
              {sameLine.map((b) => (
                <option key={b.id} value={b.id}>
                  Interno {b.internal} · {b.max - b.occupancy} libres
                </option>
              ))}
            </select>
            {sameLine.length === 0 && (
              <p className="mt-1 text-xs text-(--psj-muted-strong)">Ninguna unidad de tu línea tiene cupo para todos tus pasajeros.</p>
            )}
          </div>
          <fieldset>
            <legend className="psj-label">Pago abonado se acredita a</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["descanso", "Unidad en descanso"],
                  ["saliente", "Unidad saliente"],
                ] as const
              ).map(([v, label]) => (
                <button
                  type="button"
                  key={v}
                  aria-pressed={credit === v}
                  onClick={() => setCredit(v)}
                  className="psj-choice"
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            className="psj-btn psj-btn-primary psj-btn-lg"
            disabled={!outId || bus.status !== "activo"}
            onClick={() => run(() => restTransfer(bus.id, outId, credit), "Trasbordo registrado. Tu unidad quedó en descanso.")}
          >
            Trasladar y entrar en descanso
          </button>
        </div>

        {myLedger.length > 0 && (
          <ul className="mt-4 divide-y divide-(--psj-line) text-sm">
            {myLedger.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2">
                <span>
                  {l.passengers} pasajeros hacia {l.toBus.replace("-", " / ")}
                  <span className="block text-xs text-(--psj-muted-strong)">
                    Acreditado a {l.creditedTo === "descanso" ? "unidad en descanso" : "unidad saliente"}
                  </span>
                </span>
                <span className="font-semibold">Bs {l.amount.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
