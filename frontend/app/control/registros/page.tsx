"use client";

import { useState } from "react";
import { useFetch } from "@/lib/api";
import { Chip, Empty, Page, QueryState, Table } from "@/components/control/ui";

interface Student {
  studentCode: string;
  document: string | null;
  fullName: string;
  email: string | null;
  academicLevel: string;
  academicYear: number | null;
  status: "ACTIVE" | "INACTIVE" | "GRADUATED" | "UNKNOWN";
}

interface Institution {
  institutionId: string;
  result: "OK" | "UNAVAILABLE" | "INVALID_RESPONSE";
  students?: Student[];
}

const NAMES: Record<string, { name: string; kind: string }> = {
  upds: { name: "UPDS", kind: "Universidad" },
  utepsa: { name: "UTEPSA", kind: "Universidad" },
  nur: { name: "NUR", kind: "Universidad" },
  lasalle: { name: "La Salle", kind: "Colegio" },
  dsavio: { name: "Domingo Savio", kind: "Colegio" },
  adventista: { name: "Adventista Plan Tres Mil", kind: "Colegio" },
};
const STATUS = {
  ACTIVE: { label: "Activo", tone: "good" },
  INACTIVE: { label: "Inactivo", tone: "danger" },
  GRADUATED: { label: "Egresado", tone: "neutral" },
  UNKNOWN: { label: "Sin dato", tone: "warn" },
} as const;

export default function RecordsPage() {
  const query = useFetch<Institution[]>("/control/academic-students");
  const [kind, setKind] = useState("");
  const [institution, setInstitution] = useState("");
  const [search, setSearch] = useState("");
  const needle = search.trim().toLocaleLowerCase("es-BO");
  const all = (query.data ?? []).flatMap(({ institutionId, students }) =>
    (students ?? []).map((student) => ({ ...student, institutionId })));
  const rows = all.filter((row) =>
    (!kind || NAMES[row.institutionId]?.kind === kind)
    && (!institution || row.institutionId === institution)
    && (!needle || [row.fullName, row.studentCode, row.document, row.email]
      .join(" ").toLocaleLowerCase("es-BO").includes(needle)));
  const down = (query.data ?? []).filter((item) => item.result !== "OK");

  return (
    <Page title="Registros académicos" subtitle="Estudiantes de las universidades y colegios, solo para consulta. Cada institución administra su propia base.">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="records-kind" className="psj-label">Tipo</label>
          <select id="records-kind" className="psj-input" value={kind} onChange={(event) => { setKind(event.target.value); setInstitution(""); }}>
            <option value="">Universidades y colegios</option><option value="Universidad">Universidades</option><option value="Colegio">Colegios</option>
          </select>
        </div>
        <div>
          <label htmlFor="records-institution" className="psj-label">Institución</label>
          <select id="records-institution" className="psj-input" value={institution} onChange={(event) => setInstitution(event.target.value)}>
            <option value="">Todas</option>
            {Object.entries(NAMES).filter(([, item]) => !kind || item.kind === kind).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="records-search" className="psj-label">Buscar</label>
          <input id="records-search" type="search" className="psj-input" placeholder="Nombre, código, documento o correo" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
      </div>
      <QueryState {...query} />
      {!!down.length && <p role="alert" className="text-sm text-red-700">Sin respuesta de: {down.map((item) => NAMES[item.institutionId]?.name ?? item.institutionId).join(", ")}.</p>}
      {query.data && <p role="status" className="text-sm text-(--psj-muted-strong)">{rows.length} de {all.length} estudiantes.</p>}
      {!query.loading && !rows.length ? <Empty>No hay estudiantes para estos filtros.</Empty> : !!rows.length && (
        <Table caption="Estudiantes por institución" headers={["Institución", "Código", "Nombre", "Documento", "Nivel", "Gestión", "Correo", "Estado"]}>
          {rows.map((row) => (
            <tr key={`${row.institutionId}-${row.studentCode}`}>
              <td>{NAMES[row.institutionId]?.name ?? row.institutionId}</td>
              <td className="break-all">{row.studentCode}</td><td>{row.fullName}</td>
              <td>{row.document ?? "—"}</td><td>{row.academicLevel}</td><td>{row.academicYear ?? "—"}</td>
              <td className="break-all">{row.email ?? "—"}</td>
              <td><Chip tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Chip></td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
