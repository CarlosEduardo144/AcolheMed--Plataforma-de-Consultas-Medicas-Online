package br.cefet.acolhimed.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import br.cefet.acolhimed.entity.*;
import br.cefet.acolhimed.enums.StatusConsulta;
import br.cefet.acolhimed.repository.*;

class ChatServiceTest {
    private final ConsultaRepository consultas = mock(ConsultaRepository.class);
    private final MensagemChatRepository mensagens = mock(MensagemChatRepository.class);
    private final ChatService chat = new ChatService(consultas, mensagens);
    private Consulta consulta;
    private Paciente paciente;
    private Medico medico;

    @BeforeEach void preparar() {
        paciente = new Paciente(); paciente.setId("paciente"); paciente.setNome("Paciente");
        medico = new Medico(); medico.setId("medico"); medico.setNome("Medico");
        consulta = new Consulta(); consulta.setId("consulta"); consulta.setPaciente(paciente);
        consulta.setMedico(medico); consulta.setStatus(StatusConsulta.agendada);
        when(consultas.findById("consulta")).thenReturn(Optional.of(consulta));
        when(consultas.buscarParaEnvioChat("consulta")).thenReturn(Optional.of(consulta));
    }

    @Test void bloqueiaLeituraDeTerceiro() {
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> chat.listar("consulta", "terceiro", null, null)).getStatusCode());
        verifyNoInteractions(mensagens);
    }

    @Test void bloqueiaEnvioDeTerceiro() {
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> chat.enviar("consulta", "terceiro", "Oi")).getStatusCode());
        verifyNoInteractions(mensagens);
    }

    @Test void salvaMensagemComRemetenteAutenticado() {
        when(mensagens.saveAndFlush(any(MensagemChat.class))).thenAnswer(inv -> {
            MensagemChat m = inv.getArgument(0);
            assertSame(paciente, m.getRemetente()); assertSame(consulta, m.getConsulta());
            ReflectionTestUtils.setField(m, "id", 1L); return m;
        });
        var m = chat.enviar("consulta", "paciente", "  Ola  ");
        assertEquals("Ola", m.texto()); assertTrue(m.minha()); assertEquals(1L, m.id().longValue());
    }

    @Test void consultaCanceladaPermiteLerMasNaoEnviar() {
        consulta.setStatus(StatusConsulta.cancelada);
        when(mensagens.findByConsultaIdOrderByIdDesc(eq("consulta"), any())).thenReturn(List.of());
        assertFalse(chat.listar("consulta", "medico", null, null).podeEnviar());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> chat.enviar("consulta", "medico", "Oi")).getStatusCode());
        verify(mensagens, never()).saveAndFlush(any());
    }

    @Test void identificaMensagensEOrdenaHistorico() {
        MensagemChat a = new MensagemChat(consulta, paciente, "Primeira");
        MensagemChat b = new MensagemChat(consulta, medico, "Segunda");
        ReflectionTestUtils.setField(a, "id", 1L); ReflectionTestUtils.setField(b, "id", 2L);
        when(mensagens.findByConsultaIdOrderByIdDesc(eq("consulta"), any())).thenReturn(List.of(b, a));
        var h = chat.listar("consulta", "medico", null, null);
        assertEquals("Paciente", h.interlocutor()); assertEquals("Primeira", h.mensagens().get(0).texto());
        assertFalse(h.mensagens().get(0).minha()); assertTrue(h.mensagens().get(1).minha());
    }

    @Test void rejeitaTextoVazioOuMuitoLongo() {
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> chat.enviar("consulta", "paciente", "  ")).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> chat.enviar("consulta", "paciente", "a".repeat(2001))).getStatusCode());
        verifyNoInteractions(mensagens);
    }
    @Test void bloqueiaConfirmacaoDeTerceiro() {
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> chat.marcarLidas("consulta", "terceiro", 1L)).getStatusCode());
        verifyNoInteractions(mensagens);
    }

    @Test void rejeitaCursorQueNaoPertenceAConsulta() {
        when(mensagens.existsByConsultaIdAndId("consulta", 99L)).thenReturn(false);
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> chat.marcarLidas("consulta", "paciente", 99L)).getStatusCode());
        verify(mensagens, never()).marcarLidas(anyString(), anyString(), anyLong(), any());
    }

    @Test void confirmaSomenteMensagensRecebidasAteCursorValidado() {
        when(mensagens.existsByConsultaIdAndId("consulta", 2L)).thenReturn(true);
        chat.marcarLidas("consulta", "paciente", 2L);
        verify(mensagens).marcarLidas(eq("consulta"), eq("paciente"), eq(2L), any(java.time.Instant.class));
    }

    @Test void retornaConfirmacaoMesmoSemMensagensNovas() {
        when(mensagens.findByConsultaIdAndIdGreaterThanOrderByIdAsc(eq("consulta"), eq(2L), any()))
                .thenReturn(List.of());
        when(mensagens.ultimaMinhaLida("consulta", "paciente")).thenReturn(1L);
        var h = chat.listar("consulta", "paciente", null, 2L);
        assertEquals(1L, h.ultimaMinhaLida().longValue());
        assertTrue(h.mensagens().isEmpty());
    }
}
