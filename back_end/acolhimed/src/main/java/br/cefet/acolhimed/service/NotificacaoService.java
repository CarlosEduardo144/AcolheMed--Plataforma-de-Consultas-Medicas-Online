package br.cefet.acolhimed.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.ArrayList;
import br.cefet.acolhimed.dto.ChatDTO;
import br.cefet.acolhimed.repository.MensagemChatRepository;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import br.cefet.acolhimed.dto.NotificacaoResponseDTO;
import br.cefet.acolhimed.entity.Medico;
import br.cefet.acolhimed.entity.Notificacao;
import br.cefet.acolhimed.entity.Paciente;
import br.cefet.acolhimed.entity.Usuario;
import br.cefet.acolhimed.enums.TipoNotificacao;
import br.cefet.acolhimed.exception.ResourceNotFoundException;
import br.cefet.acolhimed.repository.MedicoRepository;
import br.cefet.acolhimed.repository.NotificacaoRepository;
import java.time.ZoneId;
import br.cefet.acolhimed.repository.PacienteRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.Authentication;

@Service
public class NotificacaoService {

    @Autowired
    private NotificacaoRepository notificacaoRepository;

    @Autowired
    private MensagemChatRepository mensagensChat;

    @Autowired
    private MedicoRepository medicoRepository;

    @Autowired
    private PacienteRepository pacienteRepository;

    @Transactional
    public void criarNotificacao(
            Usuario usuario,
            TipoNotificacao tipo,
            String titulo,
            String mensagem) {

        Notificacao notificacao = new Notificacao();

        notificacao.setUsuario(usuario);
        notificacao.setTipo(tipo);
        notificacao.setTitulo(titulo);
        notificacao.setMensagem(mensagem);
        notificacao.setDataHora(LocalDateTime.now(ZoneId.of("America/Sao_Paulo")));
        notificacao.setLida(false);

        notificacaoRepository.save(notificacao);
    }

    @Transactional
    public void marcarTodasComoLidas() {

        String usuarioId = obterIdUsuarioAutenticado();

        notificacaoRepository.marcarTodasComoLidas(usuarioId);
    }

    @Transactional(readOnly = true)
    public List<NotificacaoResponseDTO> listarPorUsuario() {
        
        String usuarioId = obterIdUsuarioAutenticado();

        Medico medico = medicoRepository.findById(usuarioId).orElse(null);
        Paciente paciente = pacienteRepository.findById(usuarioId).orElse(null);

        if (medico == null && paciente == null) {
            throw new ResourceNotFoundException("Usuário não encontrado. Id: " + usuarioId);
        }

        List<NotificacaoResponseDTO> resultado = new ArrayList<>(notificacaoRepository.findByUsuarioId(usuarioId)
                .stream().map(NotificacaoResponseDTO::new).toList());
        for (var p : mensagensChat.pendencias(usuarioId)) {
            resultado.add(new NotificacaoResponseDTO(p.getConsultaId(), p.getQuantidade(),
                    LocalDateTime.ofInstant(p.getUltimaEm(), ZoneId.of("America/Sao_Paulo"))));
        }
        return resultado;
    }

    @Transactional(readOnly = true)
    public ChatDTO.Resumo resumo() {
        String usuarioId = obterIdUsuarioAutenticado();
        var pendencias = mensagensChat.pendencias(usuarioId).stream()
                .map(p -> new ChatDTO.Pendencia(p.getConsultaId(), p.getQuantidade(), p.getUltimaId())).toList();
        long total = notificacaoRepository.countByUsuarioIdAndLidaFalse(usuarioId)
                + pendencias.stream().mapToLong(ChatDTO.Pendencia::quantidade).sum();
        return new ChatDTO.Resumo(pendencias, total);
    }

    private String obterIdUsuarioAutenticado(){
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        UserDetails usuario = (UserDetails) authentication.getPrincipal();

        return usuario.getUsername();
    }
}