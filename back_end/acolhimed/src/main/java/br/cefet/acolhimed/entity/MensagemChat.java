package br.cefet.acolhimed.entity;

import java.time.Instant;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor
@Table(name = "tb_mensagens_chat", indexes = @Index(name = "idx_chat_consulta_id", columnList = "consulta_id,id"))
public class MensagemChat {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "consulta_id", nullable = false)
    private Consulta consulta;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "remetente_id", nullable = false)
    private Usuario remetente;

    @Column(nullable = false, length = 2000)
    private String texto;

    @Column(nullable = false, updatable = false)
    private Instant enviadaEm;

    // Nulo enquanto o destinatario nao abriu a conversa.
    private Instant lidaEm;

    public MensagemChat(Consulta consulta, Usuario remetente, String texto) {
        this.consulta = consulta;
        this.remetente = remetente;
        this.texto = texto;
        this.enviadaEm = Instant.now();
    }
}
