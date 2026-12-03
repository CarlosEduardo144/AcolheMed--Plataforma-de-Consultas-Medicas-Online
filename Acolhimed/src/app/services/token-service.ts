import { Injectable } from '@angular/core';
import { TokenModel } from '../model/token-model';
import { HttpHeaders } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class TokenService {
  private readonly AUTORIZACAO_USUARIO = 'Authorization';
  private readonly sessao = new BehaviorSubject<string | null>(localStorage.getItem(this.AUTORIZACAO_USUARIO));
  readonly sessao$ = this.sessao.asObservable();

  constructor() {
    window.addEventListener('storage', e => {
      if (e.key === this.AUTORIZACAO_USUARIO || e.key === null) {
        this.sessao.next(localStorage.getItem(this.AUTORIZACAO_USUARIO));
      }
    });
  }

  sessaoAtual(): string | null { return localStorage.getItem(this.AUTORIZACAO_USUARIO); }

  salvar(token: string): void {
    localStorage.setItem(this.AUTORIZACAO_USUARIO, token);
    this.sessao.next(token);
  }

  excluir(): void {
    localStorage.removeItem(this.AUTORIZACAO_USUARIO);
    this.sessao.next(null);
  }

  gerarCabecalhoAutenticacao(): HttpHeaders {
    const token = localStorage.getItem(this.AUTORIZACAO_USUARIO);

    console.log('Token existe:', !!token);
    
    return new HttpHeaders({
      Authorization: token ? `Bearer ${token}` : ''
    });
  }

  extrair(): TokenModel {
  const tokenModel = new TokenModel();
  const token = localStorage.getItem(this.AUTORIZACAO_USUARIO);

  if (!token) {
    return tokenModel;
  }

  try {
    const tokenBase64 = token.split('.')[1];
    const tokenJson = atob(tokenBase64);
    const payload = JSON.parse(tokenJson);

    tokenModel.id = payload.sub;
    tokenModel.tipoUsuario = payload.tipoUsuario;
  } catch (error) {
    console.error('Erro ao extrair token JWT', error);
  }

  return tokenModel;
}
}
