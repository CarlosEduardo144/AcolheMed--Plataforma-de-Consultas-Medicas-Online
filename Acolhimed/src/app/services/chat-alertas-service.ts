import { Injectable, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { EMPTY, Subject, catchError, distinctUntilChanged, exhaustMap, filter, merge, switchMap, timer } from 'rxjs';
import { ChatService } from './chat-service';
import { TokenService } from './token-service';
import { ResumoChat } from '../model/chat';

@Injectable({ providedIn: 'root' })
export class ChatAlertasService {
  private readonly contadores = signal<Record<string, number>>({});
  readonly total = signal(0);
  private readonly atualizar$ = new Subject<void>();
  private vistos = new Map<string, number>();
  private iniciado = false;
  private toast?: Awaited<ReturnType<ToastController['create']>>;
  private versao = 0;
  private sessao: string | null = null;

  constructor(private chat: ChatService, private token: TokenService, private router: Router,
              private toastController: ToastController) {
    this.token.sessao$.pipe(distinctUntilChanged(), switchMap(sessao => {
      this.limpar(); this.sessao = sessao;
      if (!sessao) return EMPTY;
      return merge(timer(0, 3000), this.atualizar$).pipe(exhaustMap(() => {
        if (this.token.sessaoAtual() !== sessao || document.visibilityState !== 'visible' || this.rotaPublica()) return EMPTY;
        return this.chat.resumo().pipe(catchError(e => {
          if (e.status === 401 || e.status === 403) this.limpar();
          return EMPTY;
        }));
      }));
    })).subscribe(resumo => this.receber(resumo));
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      if (this.rotaPublica()) this.limpar();
      else this.atualizar();
    });
  }

  quantidade(id: string): number { return this.contadores()[id] ?? 0; }
  atualizar(): void { this.atualizar$.next(); }
  private rotaPublica(): boolean { return /^\/(login|cadastro|validar-prescricao)(?:[/?#]|$)/.test(this.router.url); }
  private chatAberto(id: string): boolean { return this.router.url.split(/[?#]/)[0] === '/chat/' + encodeURIComponent(id); }

  private limpar(): void {
    this.versao++; this.contadores.set({}); this.total.set(0); this.vistos.clear(); this.iniciado = false;
    void this.toast?.dismiss().catch(() => {}); this.toast = undefined;
  }

  private receber(resumo: ResumoChat): void {
    if (!this.sessao || this.token.sessaoAtual() !== this.sessao || this.rotaPublica()) return;
    const contadores: Record<string, number> = {};
    for (const c of resumo.conversas) contadores[c.consultaId] = c.quantidade;
    this.contadores.set(contadores);
    this.total.set(resumo.totalNotificacoes);
    const novas = resumo.conversas.filter(c => this.iniciado && c.ultimaId > (this.vistos.get(c.consultaId) ?? 0)
      && !this.chatAberto(c.consultaId));
    for (const c of resumo.conversas) this.vistos.set(c.consultaId, Math.max(c.ultimaId, this.vistos.get(c.consultaId) ?? 0));
    this.iniciado = true;
    if (novas.length && document.visibilityState === 'visible') {
      const maisRecente = novas.reduce((a, c) => a.ultimaId > c.ultimaId ? a : c);
      void this.avisar(maisRecente.consultaId, novas.length > 1);
    }
  }

  private async avisar(id: string, varias: boolean): Promise<void> {
    const versao = ++this.versao;
    const sessao = this.sessao;
    try {
      await this.toast?.dismiss();
      const toast = await this.toastController.create({
        header: varias ? 'Novas mensagens' : 'Nova mensagem',
        message: 'Você recebeu mensagem no chat de uma consulta.',
        duration: 4500, position: 'top', color: 'primary',
        buttons: [{ text: varias ? 'Ver avisos' : 'Abrir conversa', handler: () => {
          if (sessao && this.token.sessaoAtual() === sessao) {
            void this.router.navigate(varias ? ['/notificacoes'] : ['/chat', id]);
          }
        } }, { text: 'Fechar', role: 'cancel' }]
      });
      if (versao !== this.versao || this.token.sessaoAtual() !== sessao || this.rotaPublica() || this.chatAberto(id)) return;
      this.toast = toast;
      await toast.present();
    } catch { /* Aviso visual opcional; os contadores continuam disponiveis. */ }
  }
}
