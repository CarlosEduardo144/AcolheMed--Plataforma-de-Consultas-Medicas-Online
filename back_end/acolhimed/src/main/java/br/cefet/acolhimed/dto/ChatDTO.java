package br.cefet.acolhimed.dto;

import java.time.Instant;
import java.util.List;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class ChatDTO {
    private ChatDTO() {}
    public record Envio(@NotBlank @Size(max = 2000) String texto) {}
    public record Mensagem(Long id, String texto, Instant enviadaEm, boolean minha, boolean lida) {}
    public record Historico(String interlocutor, boolean podeEnviar, List<Mensagem> mensagens, boolean mais, Long ultimaMinhaLida) {}
    public record Leitura(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Positive Long ateId) {}
    public record Pendencia(String consultaId, long quantidade, Long ultimaId) {}
    public record Resumo(List<Pendencia> conversas, long totalNotificacoes) {}
}
