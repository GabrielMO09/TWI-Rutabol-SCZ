import { createServer } from 'node:http';
import type { Profile } from '../micros/models';
import { fixture } from '../test-support';
import { AcademicGateway, gatewayFromEnv, gatewayId } from './academic.gateway';
import type { AcademicRecord, Verification } from './academic.gateway';
import { AccreditationFacade, NOT_ENROLLED, UNVERIFIED_NOTE } from './accreditation.facade';

/** Gateway falso: responde lo que cada prueba ordene y anota lo que le preguntaron. */
class FakeGateway extends AcademicGateway {
  answer: Verification = { result: 'NOT_FOUND' };
  asked: string[] = [];

  verify(institutionId: string, studentCode: string) {
    this.asked.push(`${institutionId}:${studentCode}`);
    return Promise.resolve(this.answer);
  }

  found(record: Partial<AcademicRecord> = {}) {
    this.answer = { result: 'FOUND', record: { status: 'ACTIVE', document: null, email: null, ...record } };
  }
}

describe('Solicitud de acreditación (Facade y Strategy)', () => {
  let context: ReturnType<typeof fixture>;
  let gateway: FakeGateway;
  let facade: AccreditationFacade;
  let school: string;
  let actor: Profile;
  const university = 'lucia.vaca@upds.edu.bo';
  const input = { institution: 'UPDS', code: university, institutionalCode: 'upds-2026-0009' };

  beforeEach(async () => {
    context = fixture();
    await context.ready;
    actor = context.accreditation.profile('control@rutabol.bo');
    school = (await context.institutions.create(actor, { name: 'Colegio La Salle', type: 'colegio' })).id;
    gateway = new FakeGateway();
    facade = new AccreditationFacade(
      context.accreditation, context.institutions, context.audit, context.notifications, gateway,
    );
  });

  afterEach(() => context.close());

  it('universidad: pregunta por la matrícula y exige confirmar el correo aunque la institución lo tenga', async () => {
    gateway.found({ email: university.toUpperCase() });
    const { accreditation } = await facade.request(university, input);
    expect(gateway.asked).toEqual(['upds:UPDS-2026-0009']);
    expect(accreditation).toMatchObject({ status: 'pendiente', emailVerified: false });
    expect(accreditation.note).toBeUndefined();
    await expect(context.accreditation.decision(actor, accreditation.id, { status: 'aprobada' }))
      .rejects.toThrow('Primero debe confirmarse el correo institucional.');
  });

  it('universidad: rechaza correo ajeno, estudiante no vigente, CI distinto e inexistente', async () => {
    const before = context.accreditation.get(university);
    for (const record of [
      { email: 'otra@upds.edu.bo' }, { email: university, status: 'GRADUATED' as const },
      { email: university, status: 'UNKNOWN' as const },
    ]) {
      gateway.found(record);
      await expect(facade.request(university, input)).rejects.toThrow(NOT_ENROLLED);
    }
    gateway.found({ email: university, document: '99000002' });
    const fields = context.accreditation.prepare(university, input);
    await expect(facade.verify(fields, '1234567')).rejects.toThrow(NOT_ENROLLED);
    await expect(facade.verify(fields, '99000002')).resolves.toEqual({});
    gateway.answer = { result: 'NOT_FOUND' };
    await expect(facade.request(university, input)).rejects.toThrow(NOT_ENROLLED);
    expect(context.accreditation.get(university)).toEqual(before);
  });

  it('colegio: valida el RUDE; sin CI en la institución basta el código, con CI distinto no', async () => {
    const body = { institution: school, code: 'rude80480123' };
    gateway.found({ document: null });
    await expect(facade.request('rude80480123', body)).resolves.toMatchObject({
      accreditation: { status: 'pendiente', emailVerified: true },
    });
    expect(gateway.asked).toEqual(['lasalle:RUDE80480123']);
    const fields = context.accreditation.prepare('rude80480123', body);
    await expect(facade.verify(fields, '1234567')).resolves.toEqual({});
    gateway.found({ document: '96000002' });
    await expect(facade.verify(fields, '1234567')).rejects.toThrow(NOT_ENROLLED);
    gateway.found({ status: 'INACTIVE' });
    await expect(facade.verify(fields)).rejects.toThrow(NOT_ENROLLED);
    await expect(facade.request('rude80480123', { ...body, code: 'LS-000002' })).rejects.toThrow('El código RUDE');
  });

  it.each(['UNAVAILABLE', 'INVALID_RESPONSE'] as const)(
    '%s: queda pendiente con nota, sin beneficio, y avisa', async (result) => {
      gateway.answer = { result };
      const { accreditation } = await facade.request(university, input);
      expect(accreditation).toMatchObject({ status: 'pendiente', note: UNVERIFIED_NOTE });
      expect(context.accreditation.profile(university).fareCategory).toBe('general');
      expect(context.memory.audit.at(-1)).toMatchObject({ action: 'acreditacion.verificar', result: 'error' });
      expect(context.memory.notifications.get(university)).toHaveLength(1);
    });

  it('una institución sin API sigue en el registro académico', async () => {
    await context.institutions.create(actor, { name: 'Otra', type: 'universidad', emailDomain: 'otra.edu.bo' });
    const spy = jest.spyOn(context.institutions, 'enrolled').mockResolvedValue(false);
    await expect(facade.request(university, { ...input, institution: 'Otra', code: 'a@otra.edu.bo' }))
      .rejects.toThrow(NOT_ENROLLED);
    expect(spy).toHaveBeenCalled();
    expect(gateway.asked).toEqual([]);
  });

  it('reconoce las seis instituciones del catálogo', () => {
    const item = { id: '1', address: null, extraDomains: [], enabled: true };
    const ids = [
      ...['upds.edu.bo', 'utepsa.edu', 'nur.edu'].map((emailDomain) =>
        gatewayId({ ...item, name: 'x', type: 'universidad', emailDomain })),
      ...['Colegio La Salle', 'Colegio Domingo Savio', 'Unidad Educativa Adventista Plan Tres Mil'].map((name) =>
        gatewayId({ ...item, name, type: 'colegio', emailDomain: null })),
    ];
    expect(ids).toEqual(['upds', 'utepsa', 'nur', 'lasalle', 'dsavio', 'adventista']);
  });

  it('el cliente HTTP trata error, respuesta rota y caída como UNAVAILABLE', async () => {
    let status = 200;
    let body = '{"result":"NOT_FOUND"}';
    let key: unknown;
    const server = createServer((req, res) => {
      key = req.headers['x-api-key'];
      res.writeHead(status).end(body);
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const client = gatewayFromEnv({ GATEWAY_URL: url, GATEWAY_API_KEY: 'clave' })!;
    await expect(client.verify('upds', 'X-1')).resolves.toEqual({ result: 'NOT_FOUND' });
    expect(key).toBe('clave');
    for (const [code, text] of [[401, '{}'], [200, '{mal'], [200, '{"result":"FOUND"}']] as const) {
      status = code;
      body = text;
      await expect(client.verify('upds', 'X-1')).resolves.toEqual({ result: 'UNAVAILABLE' });
    }
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await expect(client.verify('upds', 'X-1')).resolves.toEqual({ result: 'UNAVAILABLE' });
    expect(gatewayFromEnv({ GATEWAY_URL: url, ACADEMIC_PROVIDER: 'legacy' })).toBeNull();
    expect(gatewayFromEnv({})).toBeNull();
  });
});
