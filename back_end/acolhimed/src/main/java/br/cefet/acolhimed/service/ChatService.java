package br.cefet.acolhimed.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import br.cefet.acolhimed.dto.ChatDTO;
import br.cefet.acolhimed.entity.Consulta;
import br.cefet.acolhimed.entity.MensagemChat;
import br.cefet.acolhimed.entity.Usuario;
import br.cefet.acolhimed.enums.StatusConsulta;
import br.cefet.acolhimed.repository.ConsultaRepository;
import br.cefet.acolhimed.repository.MensagemChatRepository;

@Service
public class ChatService {
    private static final int LIMITE = 50;
    private final ConsultaRepository consultas;
    private final MensagemChatRepository mensagens;

    public ChatService(ConsultaRepository consultas, MensagemChatRepository mensagens) {
        this.consultas = consultas;
        this.mensagens = mensagens;
    }

    @Transactional(readOnly = true)
    public ChatDTO.Historico listar(String consultaId, String usuarioId, Long antes, Long depois) {
        if ((antes != null && depois != null) || (antes != null && antes <= 0) || (depois != null && depois < 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cursor invalido.");
        }
        Consulta consulta = consultas.findById(consultaId).orElseThrow(ChatService::naoEncontrada);
        Usuario remetente = participante(consulta, usuarioId);
        String interlocutor = remetente.getId().equals(consulta.getPaciente().getId())
                ? consulta.getMedico().getNome() : consulta.getPaciente().getNome();
        var pagina = PageRequest.of(0, LIMITE + 1);
        List<MensagemChat> registros = depois != null
                ? mensagens.findByConsultaIdAndIdGreaterThanOrderByIdAsc(consultaId, depois, pagina)
                : antes != null
                ? mensagens.findByConsultaIdAndIdLessThanOrderByIdDesc(consultaId, antes, pagina)
                : mensagens.findByConsultaIdOrderByIdDesc(consultaId, pagina);
        boolean mais = registros.size() > LIMITE;
        List<MensagemChat> lote = new ArrayList<>(registros.subList(0, Math.min(LIMITE, registros.size())));
        if (depois == null) Collections.reverse(lote);
        return new ChatDTO.Historico(interlocutor, podeEnviar(consulta),
                lote.stream().map(m -> dto(m, usuarioId)).toList(), mais,
                mensagens.ultimaMinhaLida(consultaId, usuarioId));
    }

    @Transactional
    public ChatDTO.Mensagem enviar(String consultaId, String usuarioId, String texto) {
        Consulta consulta = consultas.buscarParaEnvioChat(consultaId).orElseThrow(ChatService::naoEncontrada);
        Usuario remetente = participante(consulta, usuarioId);
        if (!podeEnviar(consulta)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Consulta cancelada: chat somente para leitura.");
        }
        if (texto == null || texto.isBlank() || texto.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mensagem invalida.");
        }
        return dto(mensagens.saveAndFlush(new MensagemChat(consulta, remetente, texto.strip())), usuarioId);
    }

    @Transactional
    public void marcarLidas(String consultaId, String usuarioId, Long ateId) {
        Consulta consulta = consultas.buscarParaEnvioChat(consultaId).orElseThrow(ChatService::naoEncontrada);
        participante(consulta, usuarioId);
        if (ateId == null || ateId <= 0 || !mensagens.existsByConsultaIdAndId(consultaId, ateId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cursor de leitura invalido.");
        }
        mensagens.marcarLidas(consultaId, usuarioId, ateId, Instant.now());
    }

    private Usuario participante(Consulta consulta, String usuarioId) {
        if (consulta.getPaciente().getId().equals(usuarioId)) return consulta.getPaciente();
        if (consulta.getMedico().getId().equals(usuarioId)) return consulta.getMedico();
        // Mesmo retorno de consulta inexistente para nao revelar sua existencia.
        throw naoEncontrada();
    }

    private static boolean podeEnviar(Consulta consulta) {
        return consulta.getStatus() != StatusConsulta.cancelada;
    }

    private static ResponseStatusException naoEncontrada() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversa nao encontrada.");
    }

    private static ChatDTO.Mensagem dto(MensagemChat mensagem, String usuarioId) {
        return new ChatDTO.Mensagem(mensagem.getId(), mensagem.getTexto(), mensagem.getEnviadaEm(),
                usuarioId.equals(mensagem.getRemetente().getId()), mensagem.getLidaEm() != null);
    }
}
