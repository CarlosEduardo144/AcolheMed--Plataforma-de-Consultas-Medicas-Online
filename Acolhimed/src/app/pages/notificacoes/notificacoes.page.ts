import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonTitle, IonToolbar, NavController } from '@ionic/angular/standalone';
import { NotificacaoModel } from 'src/app/model/notificacao-model';
import { NotificacaoService } from 'src/app/services/notificacao-service';
import { ToastController } from '@ionic/angular';
import { TokenModel } from 'src/app/model/token-model';
import { Subscription, timer, exhaustMap, catchError, EMPTY } from 'rxjs';
import { ChatAlertasService } from 'src/app/services/chat-alertas-service';
import { TokenService } from 'src/app/services/token-service';


interface GrupoNotificacoesDia {
  label: string;
  notificacoes: NotificacaoModel[];
}

@Component({
  selector: 'app-notificacoes',
  templateUrl: './notificacoes.page.html',
  styleUrls: ['./notificacoes.page.scss'],
  standalone: true,
  imports: [IonContent, IonHeader, IonTitle, IonToolbar, CommonModule, FormsModule]
})
export class NotificacoesPage implements OnDestroy {
  private atualizacoes = new Subscription();
  private ativa = false;
  private marcou = false;

  // Vem do serviço/backend — populado em ngOnInit
  notificacoes: NotificacaoModel[] = [];
  carregando = true;
  token: TokenModel;

  constructor(private navCtrl: NavController,
    private toastController: ToastController,
    private tokenService: TokenService,
    private notificacaoService: NotificacaoService, private alertas: ChatAlertasService) {
    this.token = new TokenModel();
  }

  ionViewWillEnter() {
    this.ionViewWillLeave();
    this.atualizacoes = new Subscription(); this.ativa = true; this.marcou = false;
    this.carregando = true; this.token = this.tokenService.extrair();
    if (!this.token.id) { this.carregando = false; return; }
    const sessao = this.tokenService.sessaoAtual();
    this.atualizacoes.add(this.tokenService.sessao$.subscribe(atual => {
      if (atual !== sessao) this.ionViewWillLeave();
    }));
    this.atualizacoes.add(timer(0, 3000).pipe(exhaustMap(() => {
      if (!this.ativa || this.tokenService.sessaoAtual() !== sessao || document.visibilityState !== 'visible') return EMPTY;
      return this.notificacaoService.listar(this.token.id).pipe(catchError(() => {
        this.carregando = false; return EMPTY;
      }));
    })).subscribe(notificacoes => {
      if (!this.ativa || this.tokenService.sessaoAtual() !== sessao) return;
      this.notificacoes = notificacoes; this.carregando = false;
      if (!this.marcou && notificacoes.some(n => n.tipo !== 'chat' && !n.lida)) {
        this.marcou = true;
        this.atualizacoes.add(this.notificacaoService.marcarComoLidas(this.token.id).subscribe({
          next: () => this.alertas.atualizar(), error: () => { this.marcou = false; }
        }));
      }
    }));
  }

  ionViewWillLeave() { this.ativa = false; this.atualizacoes.unsubscribe(); this.notificacoes = []; }
  ngOnDestroy() { this.ionViewWillLeave(); }

  abrirConversa(notificacao: NotificacaoModel) {
    if (notificacao.tipo === 'chat' && notificacao.consultaId) {
      this.navCtrl.navigateForward(['/chat', notificacao.consultaId]);
    }
  }

  get gruposPorDia(): GrupoNotificacoesDia[] {
    const grupos = new Map<string, NotificacaoModel[]>();

    const ordenadas = [...this.notificacoes].sort((a, b) => b.dataHora.getTime() - a.dataHora.getTime());

    for (const notificacao of ordenadas) {
      const chave = notificacao.dataHora.toDateString();
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave)!.push(notificacao);
    }

    return Array.from(grupos.entries()).map(([chave, notificacoes]) => ({
      label: this.formatarLabelDia(notificacoes[0].dataHora),
      notificacoes,
    }));
  }

  private formatarLabelDia(data: Date): string {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const ontem = new Date(hoje);
    ontem.setDate(ontem.getDate() - 1);

    const dataZerada = new Date(data);
    dataZerada.setHours(0, 0, 0, 0);

    if (dataZerada.getTime() === hoje.getTime()) return 'Hoje';
    if (dataZerada.getTime() === ontem.getTime()) return 'Ontem';

    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
  }

  horarioFormatado(notificacao: NotificacaoModel): string {
    const label = this.formatarLabelDia(notificacao.dataHora);
    const hora = notificacao.dataHora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${label}, ${hora}`;
  }

  async exibirMensagem(texto: string) {

    const toast = await this.toastController.create({
      message: texto,
      duration: 1500
    });

    toast.present();

  }

}
