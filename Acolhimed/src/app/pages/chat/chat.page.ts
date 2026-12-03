import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton } from '@ionic/angular/standalone';
import { Subscription, timer, exhaustMap, EMPTY, catchError, finalize } from 'rxjs';
import { ChatService } from '../../services/chat-service';
import { ChatAlertasService } from '../../services/chat-alertas-service';
import { TokenService } from '../../services/token-service';
import { HistoricoChat, MensagemChat } from '../../model/chat';

@Component({
  selector: 'app-chat', standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton],
  templateUrl: './chat.page.html', styleUrls: ['./chat.page.scss']
})
export class ChatPage implements OnDestroy {
  @ViewChild('historico') historico?: ElementRef<HTMLDivElement>;
  mensagens: MensagemChat[] = [];
  interlocutor = '';
  texto = '';
  podeEnviar = false;
  maisAntigas = false;
  carregando = true;
  enviando = false;
  carregandoAntigas = false;
  erro = '';
  erroEnvio = '';
  destinoVoltar = '/consultas';
  private id = '';
  private sessao: string | null = null;
  private ativo = false;
  private fatal = false;
  private inicializado = false;
  private ultimoRecebido = 0;
  private ultimaConfirmada = 0;
  private confirmando = false;
  private ultimaMinhaLida = 0;
  private subs = new Subscription();
  private scrollTimer?: ReturnType<typeof setTimeout>;

  constructor(private route: ActivatedRoute, private chat: ChatService, private token: TokenService, private alertas: ChatAlertasService) {}

  ionViewWillEnter(): void {
    this.parar();
    this.subs = new Subscription();
    this.ativo = true;
    this.sessao = this.token.sessaoAtual();
    this.fatal = false;
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    this.destinoVoltar = this.token.extrair().tipoUsuario === 'medico' ? '/agendamentos' : '/consultas';
    this.mensagens = []; this.interlocutor = ''; this.texto = '';
    this.erro = ''; this.erroEnvio = ''; this.carregando = true;
    this.podeEnviar = false; this.maisAntigas = false; this.inicializado = false;
    this.ultimoRecebido = 0;
    this.ultimaConfirmada = 0; this.confirmando = false; this.ultimaMinhaLida = 0;
    this.subs.add(this.token.sessao$.subscribe(sessao => {
      if (sessao !== this.sessao) this.falha({ status: 401 });
    }));
    this.subs.add(timer(0, 3000).pipe(exhaustMap(() => {
      if (this.fatal || !this.ativo || document.visibilityState !== 'visible') return EMPTY;
      return this.chat.listar(this.id, this.inicializado ? { depois: this.ultimoRecebido } : undefined)
        .pipe(catchError(e => { this.falha(e); return EMPTY; }));
    })).subscribe(h => this.receber(h)));
  }

  ionViewWillLeave(): void { this.parar(); }
  ngOnDestroy(): void { this.parar(); }

  private parar(): void {
    this.ativo = false;
    this.subs.unsubscribe();
    if (this.scrollTimer) clearTimeout(this.scrollTimer);
    this.enviando = false; this.carregandoAntigas = false;
    // Ionic pode manter a pagina em cache; remova dados clinicos ao sair.
    this.mensagens = []; this.texto = ''; this.interlocutor = ''; this.podeEnviar = false;
  }

  private receber(h: HistoricoChat): void {
    if (!this.ativo || this.fatal) return;
    const primeira = !this.inicializado;
    const pertoDoFim = this.estaNoFim();
    const quantidade = this.mensagens.length;
    this.interlocutor = h.interlocutor;
    this.podeEnviar = h.podeEnviar;
    this.carregando = false; this.erro = '';
    if (primeira) this.maisAntigas = h.mais;
    this.inicializado = true;
    this.ultimaMinhaLida = Math.max(this.ultimaMinhaLida, h.ultimaMinhaLida ?? 0);
    this.juntar(h.mensagens);
    // Somente avanca o cursor com mensagens retornadas pela leitura, nao pelo POST.
    for (const m of h.mensagens) this.ultimoRecebido = Math.max(this.ultimoRecebido, m.id);
    if (primeira || (pertoDoFim && this.mensagens.length !== quantidade)) this.rolarParaFim();
    else this.confirmarLeitura();
  }

  enviar(): void {
    const texto = this.texto.trim();
    if (!this.ativo || !this.podeEnviar || this.enviando || !texto || texto.length > 2000) return;
    this.enviando = true; this.erroEnvio = '';
    this.subs.add(this.chat.enviar(this.id, texto).pipe(finalize(() => this.enviando = false)).subscribe({
      next: m => { if (this.fatal || !this.ativo) return; this.juntar([m]); this.texto = ''; this.rolarParaFim(); },
      error: e => {
        if (e.status === 401 || e.status === 403 || e.status === 404) this.falha(e);
        else if (e.status === 409) { this.podeEnviar = false; this.erroEnvio = 'Consulta cancelada. Chat somente para leitura.'; }
        else this.erroEnvio = 'Não foi possível confirmar o envio. Confira o histórico antes de tentar novamente.';
      }
    }));
  }

  carregarAntigas(): void {
    if (!this.maisAntigas || this.carregandoAntigas || !this.mensagens.length) return;
    const el = this.historico?.nativeElement;
    const alturaAnterior = el?.scrollHeight ?? 0;
    const posicaoAnterior = el?.scrollTop ?? 0;
    this.carregandoAntigas = true;
    this.subs.add(this.chat.listar(this.id, { antes: this.mensagens[0].id })
      .pipe(finalize(() => this.carregandoAntigas = false)).subscribe({
        next: h => {
          if (this.fatal || !this.ativo) return;
          this.maisAntigas = h.mais; this.juntar(h.mensagens);
          if (this.scrollTimer) clearTimeout(this.scrollTimer);
          this.scrollTimer = setTimeout(() => {
            if (el && this.ativo) el.scrollTop = posicaoAnterior + el.scrollHeight - alturaAnterior;
          }, 0);
        }, error: e => this.falha(e)
      }));
  }

  private juntar(lote: MensagemChat[]): void {
    const mapa = new Map(this.mensagens.map(m => [m.id, m]));
    lote.forEach(m => mapa.set(m.id, m));
    this.mensagens = [...mapa.values()].sort((a, b) => a.id - b.id);
  }

  foiLida(m: MensagemChat): boolean { return m.lida || (m.minha && m.id <= this.ultimaMinhaLida); }

  confirmarLeitura(): void {
    if (!this.ativo || this.fatal || !this.inicializado || this.confirmando || !this.estaNoFim()
      || document.visibilityState !== 'visible' || !this.historico?.nativeElement) return;
    const ateId = this.ultimoRecebido;
    if (!ateId || ateId <= this.ultimaConfirmada) return;
    this.confirmando = true;
    this.subs.add(this.chat.marcarLidas(this.id, ateId).pipe(finalize(() => this.confirmando = false)).subscribe({
      next: () => { this.ultimaConfirmada = Math.max(this.ultimaConfirmada, ateId); this.alertas.atualizar(); },
      error: e => { if ([401, 403, 404].includes(e.status)) this.falha(e); }
    }));
  }

  private falha(e: { status?: number }): void {
    this.carregando = false;
    if (e.status === 401 || e.status === 403 || e.status === 404) {
      this.fatal = true; this.podeEnviar = false; this.mensagens = []; this.maisAntigas = false;
      this.interlocutor = ''; this.texto = '';
      this.erro = 'Conversa indisponível ou sessão expirada. Volte e entre novamente.';
    } else this.erro = 'Conexão indisponível. Tentando atualizar automaticamente…';
  }

  private estaNoFim(): boolean {
    const el = this.historico?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 100;
  }

  private rolarParaFim(): void {
    if (this.scrollTimer) clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      const el = this.historico?.nativeElement;
      if (el && this.ativo) { el.scrollTop = el.scrollHeight; this.confirmarLeitura(); }
    }, 0);
  }
}
