import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorDeGoogleAds, leerError } from './errores';

const API = 'https://googleads.googleapis.com/v26';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOCAR = 'https://oauth2.googleapis.com/revoke';
export const PERMISO = 'https://www.googleapis.com/auth/adwords';
const ESPERA_MS = 30_000;

export type Fila = Record<string, Record<string, unknown> | undefined>;

/** Las llamadas a Google, sin saber de negocios. Todo error sale como ErrorDeGoogleAds. */
@Injectable()
export class GoogleAdsClient {
  constructor(private readonly config: ConfigService) {}

  private get credenciales() {
    const leer = (k: string) => this.config.get<string>(k)?.trim() || '';
    return { id: leer('GOOGLE_ADS_CLIENT_ID'), secreto: leer('GOOGLE_ADS_CLIENT_SECRET'), vuelta: leer('GOOGLE_ADS_REDIRECT_URI') };
  }

  /** Sin las credenciales del proyecto de Google Cloud, la pantalla dice que todavía no está. */
  get configurado(): boolean {
    const { id, secreto, vuelta } = this.credenciales;
    return !!(id && secreto && vuelta && this.config.get<string>('GOOGLE_ADS_TOKEN_KEY'));
  }

  urlDePermiso(state: string): string {
    const { id, vuelta } = this.credenciales;
    // `consent`: sin esto Google no vuelve a mandar el refresh_token a quien ya había aceptado.
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: id, redirect_uri: vuelta, response_type: 'code', scope: PERMISO, access_type: 'offline', prompt: 'consent', state })}`;
  }

  private async pedir(url: string, init: RequestInit): Promise<{ status: number; cuerpo: unknown }> {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ESPERA_MS) });
      return { status: r.status, cuerpo: await r.json().catch(() => null) };
    } catch (e) {
      throw new ErrorDeGoogleAds(0, [], [], String(e));
    }
  }

  private async token(datos: Record<string, string>) {
    const { id, secreto } = this.credenciales;
    const { status, cuerpo } = await this.pedir(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secreto, ...datos }) });
    const r = (cuerpo ?? {}) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string };
    if (status !== 200 || !r.access_token) throw new ErrorDeGoogleAds(status, r.error ? [r.error] : [], [], 'no dio el token');
    return { accessToken: r.access_token, refreshToken: r.refresh_token ?? null, duraS: r.expires_in ?? 3600, permisos: (r.scope ?? '').split(' ') };
  }

  canjear(code: string) {
    return this.token({ grant_type: 'authorization_code', code, redirect_uri: this.credenciales.vuelta });
  }

  renovar(refreshToken: string) {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  async revocar(refreshToken: string): Promise<void> {
    await this.pedir(REVOCAR, { method: 'POST', body: new URLSearchParams({ token: refreshToken }) });
  }

  private async llamar<T>(token: string, ruta: string, body?: unknown): Promise<T> {
    const { status, cuerpo } = await this.pedir(`${API}/${ruta}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (status < 200 || status >= 300) throw leerError(status, cuerpo);
    return cuerpo as T;
  }

  /** Los ids de las cuentas a las que esa persona entra directo. */
  async cuentas(token: string): Promise<string[]> {
    const r = await this.llamar<{ resourceNames?: string[] }>(token, 'customers:listAccessibleCustomers');
    return (r.resourceNames ?? []).map((n) => n.split('/')[1]);
  }

  async consultar(token: string, customerId: string, query: string): Promise<Fila[]> {
    const r = await this.llamar<{ results?: Fila[] }[]>(token, `customers/${customerId}/googleAds:searchStream`, { query });
    return (Array.isArray(r) ? r : []).flatMap((parte) => parte.results ?? []);
  }

  /** Todo o nada. Devuelve el nombre de recurso que creó cada operación, en orden. */
  async crear(token: string, customerId: string, mutateOperations: unknown[]): Promise<string[]> {
    const r = await this.llamar<{ mutateOperationResponses?: Record<string, { resourceName?: string }>[] }>(
      token, `customers/${customerId}/googleAds:mutate`, { mutateOperations, partialFailure: false },
    );
    return (r.mutateOperationResponses ?? []).map((x) => Object.values(x)[0]?.resourceName ?? '');
  }

  async cambiar(token: string, customerId: string, recurso: 'campaigns' | 'campaignBudgets', cambios: { id: string; campo: string; valor: string }[]): Promise<void> {
    await this.llamar(token, `customers/${customerId}/${recurso}:mutate`, {
      operations: cambios.map((c) => ({ update: { resourceName: `customers/${customerId}/${recurso}/${c.id}`, [c.campo]: c.valor }, updateMask: c.campo })),
    });
  }

  async lugares(token: string, texto: string): Promise<{ id: string; nombre: string }[]> {
    type Sugerencia = { geoTargetConstant?: { id?: string; name?: string; canonicalName?: string; status?: string } };
    const r = await this.llamar<{ geoTargetConstantSuggestions?: Sugerencia[] }>(token, 'geoTargetConstants:suggest', { locale: 'es', locationNames: { names: [texto] } });
    return (r.geoTargetConstantSuggestions ?? [])
      .flatMap(({ geoTargetConstant: g }) => (g?.id && g.status !== 'REMOVAL_PLANNED' ? [{ id: String(g.id), nombre: (g.canonicalName ?? g.name ?? '').replace(/,/g, ', ') }] : []))
      .slice(0, 6);
  }
}
