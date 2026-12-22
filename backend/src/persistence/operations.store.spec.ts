import { fixture } from '../test-support';
import { MemoryService } from '../micros/memory.service';
import { EventsService } from '../shared/events.service';
import { applyBusState } from './operations.store';

describe('Estado de los micros tras un reinicio', () => {
  let context: ReturnType<typeof fixture>;

  beforeEach(async () => {
    context = fixture();
    await context.ready;
  });

  afterEach(() => context.close());

  it('restaura la ocupación y la jornada guardadas, y deja igual lo que no tiene registro', () => {
    const [full, ended, untouched] = context.memory.buses;
    const before = { occupancy: untouched.occupancy, onDuty: untouched.onDuty };
    const at = new Date(1000);
    applyBusState(context.memory,
      [{ bus: full.id, value: full.max }, { bus: 'no-existe', value: 3 }],
      [{ bus: full.id, action: 'jornada.iniciar', at }, { bus: ended.id, action: 'jornada.finalizar', at }]);
    expect(full).toMatchObject({ occupancy: full.max, onDuty: true, startedAt: 1000 });
    expect(context.memory.alerts.some((alert) => alert.busId === full.id && alert.kind === 'aforo')).toBe(true);
    expect(ended.onDuty).toBe(false);
    expect(untouched).toMatchObject(before);
  });

  it('no pone en servicio un micro dado de baja', () => {
    const [bus] = context.memory.buses;
    bus.active = false;
    applyBusState(context.memory, [], [{ bus: bus.id, action: 'jornada.iniciar', at: new Date() }]);
    expect(bus.onDuty).toBe(false);
  });
});

describe('Sin datos de demostración', () => {
  const before = process.env.ENABLE_DEMO_SEED;
  let memory: MemoryService;

  beforeEach(() => {
    process.env.ENABLE_DEMO_SEED = 'false';
    memory = new MemoryService(new EventsService());
  });

  afterEach(() => {
    process.env.ENABLE_DEMO_SEED = before;
    jest.restoreAllMocks();
    memory.onModuleDestroy();
  });

  it('los micros arrancan fuera de servicio y vacíos', () => {
    expect(memory.buses.filter((bus) => bus.onDuty || bus.occupancy)).toEqual([]);
  });

  it('el simulador no cambia la ocupación de un micro en servicio', () => {
    const [bus] = memory.buses;
    Object.assign(bus, { onDuty: true, occupancy: 5 });
    jest.spyOn(Math, 'random').mockReturnValue(0);
    memory.tick();
    expect(bus.occupancy).toBe(5);
  });
});
