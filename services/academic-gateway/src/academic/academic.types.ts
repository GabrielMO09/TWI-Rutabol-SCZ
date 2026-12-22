/** El registro unificado. Lo que una institucion no tiene queda en null: no se inventa. */
export interface AcademicRecord {
  institutionId: string;
  institutionType: 'SCHOOL' | 'UNIVERSITY';
  studentCode: string;
  document: string | null;
  fullName: string;
  email: string | null;
  rude: string | null;
  academicLevel: string;
  academicYear: number | null;
  status: 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'UNKNOWN';
}

export type AcademicQuery = { studentCode?: string; document?: string };

export type VerifyResult =
  | { result: 'FOUND'; record: AcademicRecord }
  | { result: 'NOT_FOUND' | 'UNAVAILABLE' | 'INVALID_RESPONSE' };

export type ListResult =
  | { result: 'OK'; students: AcademicRecord[] }
  | { result: 'UNAVAILABLE' | 'INVALID_RESPONSE' };

export interface AcademicProvider {
  verify(query: AcademicQuery): Promise<VerifyResult>;
  list(): Promise<ListResult>;
}

export interface ProviderConfig {
  url: string;
  apiKey: string;
  timeoutMs: number;
}
