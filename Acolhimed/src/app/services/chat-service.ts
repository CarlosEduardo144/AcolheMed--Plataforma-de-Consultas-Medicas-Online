import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { HistoricoChat, MensagemChat, ResumoChat } from '../model/chat';
import { TokenService } from './token-service';

@Injectable({ providedIn: 'root' })
export class ChatService {
  constructor(private http: HttpClient, private tokenService: TokenService) {}

  listar(id: string, cursor?: { antes: number } | { depois: number }): Observable<HistoricoChat> {
    let params = new HttpParams();
    if (cursor) {
      if ('antes' in cursor) params = params.set('antes', cursor.antes);
      else params = params.set('depois', cursor.depois);
    }
    return this.http.get<HistoricoChat>(this.url(id), {
      headers: this.tokenService.gerarCabecalhoAutenticacao(), params
    });
  }

  enviar(id: string, texto: string): Observable<MensagemChat> {
    return this.http.post<MensagemChat>(this.url(id), { texto }, {
      headers: this.tokenService.gerarCabecalhoAutenticacao()
    });
  }

  marcarLidas(id: string, ateId: number): Observable<void> {
    return this.http.patch<void>(`${this.url(id)}/lidas`, { ateId }, {
      headers: this.tokenService.gerarCabecalhoAutenticacao()
    });
  }

  resumo(): Observable<ResumoChat> {
    return this.http.get<ResumoChat>(`${environment.apiUrl}/notificacoes/resumo`, {
      headers: this.tokenService.gerarCabecalhoAutenticacao()
    });
  }

  private url(id: string): string {
    return `${environment.apiUrl}/consultas/${encodeURIComponent(id)}/chat`;
  }
}
