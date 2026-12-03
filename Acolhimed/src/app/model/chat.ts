export interface MensagemChat {
  id: number;
  texto: string;
  enviadaEm: string;
  minha: boolean;
  lida: boolean;
}

export interface HistoricoChat {
  interlocutor: string;
  podeEnviar: boolean;
  mensagens: MensagemChat[];
  mais: boolean;
  ultimaMinhaLida: number | null;
}

export interface PendenciaChat { consultaId: string; quantidade: number; ultimaId: number; }
export interface ResumoChat { conversas: PendenciaChat[]; totalNotificacoes: number; }
