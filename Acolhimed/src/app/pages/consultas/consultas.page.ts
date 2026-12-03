import { Component, OnInit, inject } from '@angular/core';
import { ChatAlertasService } from 'src/app/services/chat-alertas-service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, NavController } from '@ionic/angular/standalone';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ConsultaService } from 'src/app/services/consulta-service';
import { UsuarioService } from 'src/app/services/usuario.service';
import { ToastController } from '@ionic/angular';
import { ConsultaResponseModel } from 'src/app/model/consulta-response';
import { PrescricaoService } from 'src/app/services/prescricao-service';
import { TokenService } from 'src/app/services/token-service';
import { TokenModel } from 'src/app/model/token-model';


export enum StatusConsulta {
  agendada = 'agendada',
  em_andamento = 'em_andamento',
  finalizada = 'finalizada',
  cancelada = 'cancelada',
}

type FiltroOrdenacaoAgendamento = 'recentes' | 'antigas';
type FiltroStatusAgendamento = 'todas' | StatusConsulta;

interface GrupoDia {
  label: string;
  consultas: ConsultaResponseModel[];
}

const JANELA_CANCELAMENTO_HORAS = 24;
const JANELA_CHAMADA_MINUTOS = 15; // botão de ligar ativa X min antes/depois do horário

@Component({
  selector: 'app-consultas',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IonContent],
  templateUrl: './consultas.page.html',
  styleUrls: ['./consultas.page.scss'],
})
export class ConsultasPage implements OnInit {
  readonly chatAlertas = inject(ChatAlertasService);

  StatusConsulta = StatusConsulta; // exposto pro template
  consultas: ConsultaResponseModel[];
  consultasCarregadas = false;
  usuario: any;

  painelFiltroAberto = false;
  filtroOrdenacao: FiltroOrdenacaoAgendamento = 'recentes';
  filtroStatus: FiltroStatusAgendamento = 'todas';

  consultaSelecionada: ConsultaResponseModel | null = null;
  modoPopup: 'detalhes' | 'cancelar' = 'detalhes';
  motivoCancelamento = '';
  cancelando = false;
  token: TokenModel;

  abaAtiva: 'proximas' | 'historico' = 'proximas';
  textoBusca = '';

  constructor(
    private navCtrl: NavController,
    private consultaService: ConsultaService,
    private usuarioService: UsuarioService,
    private prescricaoService: PrescricaoService,
    private toastController: ToastController,
    private route: ActivatedRoute,
    private tokenService: TokenService
  ) {
    this.consultas = [];
    this.token = new TokenModel();
  }

  ngOnInit() {
    this.token = this.tokenService.extrair();
    if (!this.token.id) {
      this.exibirMensagem('Erro ao identificar usuário.');
      return;
    } else {
      this.carregarUsuario();
      this.route.queryParams.subscribe(params => {
        if (params['aba']) {
          this.abaAtiva = params['aba'];
        }
        if (params['status']) {
          this.filtroStatus = params['status'];
        }
      });
    }

  }

  carregarConsultas() {
    this.consultasCarregadas = false;

    this.consultaService.getConsultas(this.usuario?.id).subscribe({
      next: (consultas) => {
        // dataHora vem como string (ISO) da API — converte pra Date de verdade
        this.consultas = consultas.map(c => ({
          ...c,
          dataHora: new Date(c.dataHora),
        }));
        this.consultasCarregadas = true;
      },
      error: (erro) => {
        console.error('Erro ao carregar médico', erro)
        this.consultasCarregadas = true;
        this.exibirMensagem("Erro ao carregar consultas: " + erro.error.message);
      }
    });
  }

  ionViewWillEnter(){
    this.carregarUsuario();
  }

  carregarUsuario() {
    this.usuarioService.buscarPorId(this.token.id).subscribe({
      next: (usuario) => {
        this.usuario = usuario;

        if (!this.usuario) {
          this.navCtrl.navigateBack('/login');
        }

        this.carregarConsultas();

      },
      error: (erro) => {
        console.error(erro);
        this.consultasCarregadas = true;
        this.exibirMensagem("Erro ao carregar usuário" + erro.error.message);
      }
    });
  }

  // ---- Filtragem por aba + busca ----
  get consultasFiltradas(): ConsultaResponseModel[] {
    const statusProximas = [
      StatusConsulta.agendada,
      StatusConsulta.em_andamento
    ];

    const statusHistorico = [
      StatusConsulta.finalizada,
      StatusConsulta.cancelada
    ];

    const statusPermitidos =
      this.abaAtiva === 'proximas' ? statusProximas : statusHistorico;

    const termo = this.textoBusca.trim().toLowerCase();

    return this.consultas
      // Filtra conforme a aba selecionada
      .filter(c => statusPermitidos.includes(c.status as StatusConsulta))

      // Aplica o filtro de status escolhido
      .filter(c =>
        this.filtroStatus === 'todas' ||
        c.status === this.filtroStatus
      )

      // Aplica a busca pelo nome do médico
      .filter(c =>
        !termo || c.medicoNome.toLowerCase().includes(termo)
      )

      // Aplica a ordenação escolhida
      .sort((a, b) =>
        this.filtroOrdenacao === 'recentes'
          ? b.dataHora.getTime() - a.dataHora.getTime()
          : a.dataHora.getTime() - b.dataHora.getTime()
      );
  }

  // ---- Agrupamento por dia (estilo extrato) ----
  get gruposPorDia(): GrupoDia[] {
    const grupos = new Map<string, ConsultaResponseModel[]>();

    for (const consulta of this.consultasFiltradas) {
      const chave = consulta.dataHora.toDateString();
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave)!.push(consulta);
    }

    return Array.from(grupos.entries()).map(([chave, consultas]) => ({
      label: this.formatarLabelDia(consultas[0].dataHora),
      consultas,
    }));
  }

  private formatarLabelDia(data: Date): string {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const ontem = new Date(hoje);
    ontem.setDate(ontem.getDate() - 1);

    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);

    const dataZerada = new Date(data);
    dataZerada.setHours(0, 0, 0, 0);

    const diaMes = data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });

    if (dataZerada.getTime() === hoje.getTime()) return `Hoje, ${diaMes}`;
    if (dataZerada.getTime() === ontem.getTime()) return `Ontem, ${diaMes}`;
    if (dataZerada.getTime() === amanha.getTime()) return `Amanhã, ${diaMes}`;
    return diaMes.charAt(0).toUpperCase() + diaMes.slice(1);
  }

  // ---- Regras de negócio ----
  podeCancelar(consulta: ConsultaResponseModel): boolean {
    if (consulta.status !== StatusConsulta.agendada) return false;
    const horasAteConsulta = (consulta.dataHora.getTime() - Date.now()) / (1000 * 60 * 60);
    return horasAteConsulta >= JANELA_CANCELAMENTO_HORAS;
  }

  podeChamar(consulta: ConsultaResponseModel): boolean {
    if (consulta.status === StatusConsulta.em_andamento) return true;
    if (consulta.status !== StatusConsulta.agendada) return false;
    const diffMinutos = Math.abs(consulta.dataHora.getTime() - Date.now()) / (1000 * 60);
    return diffMinutos <= JANELA_CHAMADA_MINUTOS;
  }

  podeAvaliar(consulta: ConsultaResponseModel): boolean {
    return consulta.status === StatusConsulta.finalizada && !consulta.possuiAvaliacao;
  }

  podeImprimirPrescricao(consulta: ConsultaResponseModel): boolean {
    return consulta.status === StatusConsulta.finalizada && consulta.possuiPrescricao;
  }

  horarioFormatado(consulta: ConsultaResponseModel): string {
    return consulta.dataHora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  iniciais(nome?: string): string {
    if (!nome) return '';
    return nome.trim().slice(0, 2).toUpperCase();
  }

  // ---- Ações ----
  trocarAba(aba: 'proximas' | 'historico') {
    this.abaAtiva = aba;
  }

  abrirDetalhes(consulta: ConsultaResponseModel) {

  }

  iniciarChamada(consulta: ConsultaResponseModel, event: Event) {
    this.consultaService.definirConsultaEmAndamento(consulta.id).subscribe({
      next: () => {
      },
      error: (erro) => {
        console.log(erro);
      }
    });
    event.stopPropagation();
    window.open(consulta.linkConsulta, '_system');
  }

  abrirDetalhesPopup(consulta: ConsultaResponseModel) {
    this.consultaSelecionada = consulta;
    this.modoPopup = 'detalhes';
  }

  fecharPopup() {
    this.consultaSelecionada = null;
    this.modoPopup = 'detalhes';
    this.motivoCancelamento = '';
  }

  irParaCancelamento() {
    this.modoPopup = 'cancelar';
  }

  voltarParaDetalhes() {
    this.modoPopup = 'detalhes';
    this.motivoCancelamento = '';
  }

  abrirChatPopup() {
    const consulta = this.consultaSelecionada;
    if (!consulta) return;
    this.fecharPopup();
    this.navCtrl.navigateForward(['/chat', consulta.id]);
  }

  remarcarConsulta() {
    const consulta = this.consultaSelecionada!;
    this.fecharPopup();
  }

  confirmarCancelamento() {
    if (!this.motivoCancelamento.trim()) {
      this.exibirMensagem('Descreva o motivo do cancelamento.');
      return;
    }

    this.cancelando = true;
    if (this.consultaSelecionada != null) {
      this.consultaService.cancelar(this.consultaSelecionada.id, this.motivoCancelamento).subscribe({
        next: () => {
          this.cancelando = false;
          this.exibirMensagem('Consulta cancelada.');
          this.fecharPopup();
          this.carregarConsultas();
        },
        error: (erro) => {
          this.cancelando = false;
          console.log(erro)
          this.exibirMensagem(erro?.message ?? 'Erro ao cancelar consulta.');
        }
      });
    }
  }

  avaliarConsulta(consulta: ConsultaResponseModel, event: Event) {
    event.stopPropagation();
    this.navCtrl.navigateForward(['/avaliar-consulta', consulta.id]);
  }

  imprimirPrescricao(consulta: ConsultaResponseModel) {
    this.prescricaoService.buscarPrescricaoPorConsulta(consulta.id).subscribe({
      next: (prescricao) => {
        this.prescricaoService.imprimirPrescricao(prescricao.id).subscribe({
          next: (pdf) => {
            const url = URL.createObjectURL(pdf);
            window.open(url, '_blank');
          },
          error: (erro) => {
            this.exibirMensagem(erro.error?.message ?? 'Erro ao gerar PDF da prescrição.');
          }
        });
      },
      error: (erro) => {
        this.exibirMensagem(erro.error?.message ?? 'Prescrição não encontrada.');
      }
    });
  }

  abrirNotificacoes() {
    this.navCtrl.navigateForward('/notificacoes');
  }

  abrirFiltros() {
    this.painelFiltroAberto = !this.painelFiltroAberto;
  }

  selecionarFiltroStatus(status: FiltroStatusAgendamento) {
    this.filtroStatus = status;
  }

  selecionarOrdenacao(ordenacao: FiltroOrdenacaoAgendamento) {
    this.filtroOrdenacao = ordenacao;
  }

  async exibirMensagem(texto: string) {
    const toast = await this.toastController.create({
      message: texto,
      duration: 1500
    });
    toast.present();
  }
}
