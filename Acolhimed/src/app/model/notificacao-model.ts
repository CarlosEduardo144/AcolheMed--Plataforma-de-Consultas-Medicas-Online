export type TipoNotificacao = 'lembrete' | 'cancelada' | 'receita' | 'chat';

export class NotificacaoModel {
    id: string;
    tipo: TipoNotificacao;
    titulo: string;
    mensagem: string;
    dataHora: Date;
    lida: boolean;
    consultaId?: string | null;

    constructor(){
        this.id = "";
        this.tipo = "lembrete";
        this.titulo = "";
        this.mensagem = "";
        this.dataHora = new Date();
        this.lida = false;
    }
}
