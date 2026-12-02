import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AiChatResponse,
  AuditEntry,
  HealthCheckResult,
  RdlDocumentModel,
  ReportCatalogResponse,
  UserSession,
  VersionEntry
} from '../models/report.models';

@Injectable({ providedIn: 'root' })
export class ReportApiService {
  private readonly baseUrl = 'http://localhost:5055/api';
  session: UserSession | null = null;

  constructor(private http: HttpClient) {}

  private headers(): HttpHeaders {
    return new HttpHeaders({
      'X-User-Role': this.session?.Role ?? 'Viewer',
      'X-User-Name': this.session?.Username ?? 'viewer'
    });
  }

  login(username: string, password: string): Observable<UserSession> {
    return this.http.post<UserSession>(`${this.baseUrl}/auth/login`, { Username: username, Password: password });
  }

  getReports(): Observable<ReportCatalogResponse> {
    return this.http.get<ReportCatalogResponse>(`${this.baseUrl}/reports`, { headers: this.headers() });
  }

  openReport(code: string, mode: 'live' | 'draft' = 'live'): Observable<RdlDocumentModel> {
    return this.http.get<RdlDocumentModel>(`${this.baseUrl}/reports/open?code=${code}&mode=${mode}`, {
      headers: this.headers()
    });
  }

  previewPdf(code: string, model: RdlDocumentModel): Observable<Blob> {
    return this.http.post(`${this.baseUrl}/reports/preview`, { ReportCode: code, Model: model }, {
      headers: this.headers(),
      responseType: 'blob'
    });
  }

  livePrintPdf(code: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/reports/live-pdf?code=${code}`, {
      headers: this.headers(),
      responseType: 'blob'
    });
  }

  exportReportFile(code: string, model: RdlDocumentModel): Observable<Blob> {
    return this.http.post(`${this.baseUrl}/reports/export-file`, { ReportCode: code, Model: model }, {
      headers: this.headers(),
      responseType: 'blob'
    });
  }

  healthCheck(code: string, model: RdlDocumentModel): Observable<HealthCheckResult> {
    return this.http.post<HealthCheckResult>(`${this.baseUrl}/reports/healthcheck`, { ReportCode: code, Model: model }, {
      headers: this.headers()
    });
  }

  verifyTtx(payload: {
    ReportCode: string;
    TtxName?: string;
    TtxContent?: string;
    CurrentFields: any[];
    UsedFields: string[];
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/reports/verify-ttx`, payload, {
      headers: this.headers()
    });
  }

  saveDraft(code: string, model: RdlDocumentModel): Observable<any> {
    return this.http.post(`${this.baseUrl}/reports/draft`, {
      ReportCode: code,
      Model: model,
      PerformedBy: this.session?.FullName ?? 'Designer'
    }, { headers: this.headers() });
  }

  publish(code: string, model: RdlDocumentModel, changeNote: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/reports/publish`, {
      ReportCode: code,
      Model: model,
      ChangeNote: changeNote,
      PerformedBy: this.session?.FullName ?? 'Designer'
    }, { headers: this.headers() });
  }

  getVersions(code: string): Observable<VersionEntry[]> {
    return this.http.get<VersionEntry[]>(`${this.baseUrl}/reports/versions?code=${code}`, { headers: this.headers() });
  }

  previewVersionPdf(code: string, version: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/reports/version-preview?code=${code}&version=${version}`, {
      headers: this.headers(),
      responseType: 'blob'
    });
  }

  getDiff(code: string, v1: number, v2: number): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/reports/diff?code=${code}&v1=${v1}&v2=${v2}`, {
      headers: this.headers()
    });
  }

  rollback(code: string, targetVersion: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/reports/rollback`, {
      ReportCode: code,
      TargetVersion: targetVersion,
      PerformedBy: this.session?.FullName ?? 'Admin'
    }, { headers: this.headers() });
  }

  getAudit(code: string = ''): Observable<AuditEntry[]> {
    return this.http.get<AuditEntry[]>(`${this.baseUrl}/reports/audit?code=${code}`, { headers: this.headers() });
  }

  aiChat(code: string, prompt: string, model: RdlDocumentModel): Observable<AiChatResponse> {
    return this.http.post<AiChatResponse>(`${this.baseUrl}/reports/ai-chat`, {
      ReportCode: code,
      Prompt: prompt,
      CurrentModel: model
    }, { headers: this.headers() });
  }
}
