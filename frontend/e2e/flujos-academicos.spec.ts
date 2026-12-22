import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Flujos completos contra el gateway y las seis APIs ficticias (perfil "instituciones"), con
// ENABLE_DEMO_SEED=true. Crean cuentas y cobran: usar SOLO con copias de las bases.
// E2E_FLUJOS=1 los activa; E2E_PROVEEDOR_CAIDO=1 es para correr con la API de UPDS detenida.
const API = process.env.E2E_API_URL ?? "http://localhost:3001/api";
const ORIGIN = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const down = !!process.env.E2E_PROVEEDOR_CAIDO;
const PASSWORD = "clave-ficticia-123";
// La foto del rostro es obligatoria: un píxel generado, sin imagen de nadie.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const MOBILE = { width: 390, height: 844 };

type Student = { institution: RegExp; category: "Universitario" | "Escolar"; code: string; ci: string; email: string };

const uni = (institution: RegExp, code: string, ci: string, email: string): Student =>
  ({ institution, category: "Universitario", code, ci, email });
const school = (institution: RegExp, code: string, ci: string): Student =>
  ({ institution, category: "Escolar", code, ci, email: `${code.toLowerCase()}@correo.example` });

// Datos ficticios de las semillas de cada API.
const STUDENTS: Student[] = [
  uni(/UPDS/i, "UPDS-2026-0005", "99000005", "camila.cuellar.5@upds.edu.bo"),
  uni(/UTEPSA/i, "UTP-2026-0005", "98000005", "erika.escalante.5@utepsa.edu"),
  uni(/NUR/i, "NUR-2026-0005", "97000005", "estefania.eyzaguirre.5@nur.edu"),
  school(/La Salle/i, "LS000005", "96000005"),
  school(/Domingo Savio/i, "DS000005", "95000005"),
  school(/Adventista/i, "AD000005", "94000005"),
];

test.skip(!process.env.E2E_FLUJOS, "Requiere E2E_FLUJOS=1 y el entorno completo");
test.describe.configure({ mode: "serial" });
test.use({ viewport: MOBILE });

async function register(page: Page, student: Student, name: string) {
  await page.goto("/registro");
  await page.locator("fieldset button").filter({ hasText: student.category }).click();
  await page.locator("#name").fill(name);
  await page.locator("#ci").fill(student.ci);
  await page.locator("#email").fill(student.email);
  await page.locator("#phone").fill("+591 70000000");
  const option = page.locator("#inst option").filter({ hasText: student.institution });
  await expect(option).toHaveCount(1);
  await page.locator("#inst").selectOption(await option.getAttribute("value"));
  await page.locator("#code").fill(student.code);
  await page.locator("#photo").setInputFiles({ name: "rostro.png", mimeType: "image/png", buffer: PIXEL });
  await expect(page.getByRole("button", { name: "Eliminar fotografía" })).toBeVisible();
  await page.locator("#pw").fill(PASSWORD);
  await page.locator("#confirmation").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.locator('form button[type="submit"]').click();
}

const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function staff(request: APIRequestContext, path: string, body: unknown) {
  const response = await request.post(`${API}${path}`, { data: body as object, headers: { origin: ORIGIN } });
  expect(response.ok(), `${path} respondió ${response.status()}`).toBeTruthy();
  return response.json();
}

test.describe("registro y acreditación por institución", () => {
  test.skip(down, "Se corre con todas las instituciones arriba");

  for (const [index, student] of STUDENTS.entries()) {
    test(`${student.code}: crea la cuenta y queda verificada`, async ({ page }) => {
      await register(page, student, `Prueba Flujo ${index}`);
      await expect(page).toHaveURL("/pasajero/acreditacion");
      const status = page.getByRole("region", { name: "Estado de la solicitud" });
      await expect(status).toContainText(student.institution);
      await expect(status).not.toContainText("No se pudo verificar");
      await noOverflow(page);
    });
  }

  test("un código que la institución no reconoce muestra un mensaje y no crea la cuenta", async ({ page }) => {
    await register(page, school(/La Salle/i, "LS999999", "96999999"), "Prueba Sin Registro");
    await expect(page.getByText("No encontramos tus datos vigentes").first()).toBeVisible();
    await expect(page).toHaveURL("/registro");
  });
});

test("con la institución caída la cuenta se crea y la solicitud queda pendiente", async ({ page }) => {
  test.skip(!down, "Requiere la API de UPDS detenida");
  await register(page, uni(/UPDS/i, "UPDS-2026-0006", "99000006", "pendiente.6@upds.edu.bo"), "Prueba Caída");
  await expect(page).toHaveURL("/pasajero/acreditacion");
  await expect(page.getByRole("region", { name: "Estado de la solicitud" })).toContainText("No se pudo verificar");
});

test("aprobado paga la tarifa vigente y, si el chofer rechaza, recupera el importe", async ({ page, browser, request }) => {
  test.skip(down, "Se corre con todas las instituciones arriba");
  const student = STUDENTS[3];
  await staff(request, "/auth/login/control", { id: "control@rutabol.bo", password: "control123" });
  const list = await (await request.get(`${API}/control/accreditations`)).json();
  const pending = (list as { id: string; code: string; userId: string }[]).find((item) => item.code === student.code)!;
  await staff(request, `/control/accreditations/${pending.id}/decision`, { status: "aprobada" });
  await staff(request, "/control/wallet/adjust", { userId: pending.userId, amount: 20, reason: "Saldo de prueba" });
  const fares = await (await request.get(`${API}/public/fares`)).json();
  const fare: number = (fares.current ?? fares).escolar;

  const driver = await browser.newContext({ viewport: MOBILE, geolocation: { latitude: -17.7833, longitude: -63.1821 }, permissions: ["geolocation"] });
  await staff(driver.request, "/auth/login/driver", { line: "17", internal: "045", pin: "1234" });
  await staff(driver.request, "/jornada/start", { lat: -17.7833, lng: -63.1821 });

  await page.goto("/acceso/pasajero");
  await page.getByLabel("Código RUDE, correo institucional o CI", { exact: true }).fill(student.ci);
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL("/pasajero");
  await page.goto("/pasajero/pago");
  await page.getByRole("button", { name: /Línea 17 · Interno 045/ }).click();
  const pay = page.getByRole("button", { name: `Pagar Bs ${fare.toFixed(2)}` });
  await pay.click();
  await expect(page.getByRole("heading", { name: "Pago aprobado" })).toBeVisible();
  await noOverflow(page);

  const panel = await driver.newPage();
  await panel.goto("/acceso/chofer");
  await expect(panel.locator("#line option")).not.toHaveCount(0);
  await panel.locator("#line").selectOption("17");
  await panel.locator("#int").fill("045");
  await panel.locator("#pin").fill("1234");
  await panel.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(panel).toHaveURL("/chofer");
  await panel.goto("/chofer/validacion");
  const card = panel.getByRole("listitem").filter({ hasText: "Prueba Flujo 3" });
  await card.getByRole("button", { name: "Rechazar" }).click();
  await expect(card).toHaveCount(0);
  await noOverflow(panel);
  await driver.close();

  await page.goto("/pasajero/credicard");
  await expect(page.getByText(/devoluci/i).first()).toBeVisible();
  await expect(page.getByText(/Bs\s*20[.,]00/).first()).toBeVisible();
});
