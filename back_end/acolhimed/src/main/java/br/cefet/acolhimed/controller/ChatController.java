package br.cefet.acolhimed.controller;

import java.security.Principal;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import br.cefet.acolhimed.dto.ChatDTO;
import br.cefet.acolhimed.service.ChatService;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/consultas/{consultaId}/chat")
public class ChatController {
    private final ChatService chat;
    public ChatController(ChatService chat) { this.chat = chat; }

    @GetMapping
    public ResponseEntity<ChatDTO.Historico> listar(@PathVariable String consultaId,
            @RequestParam(required = false) Long antes, @RequestParam(required = false) Long depois,
            Principal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(chat.listar(consultaId, principal.getName(), antes, depois));
    }

    @PatchMapping("/lidas")
    public ResponseEntity<Void> marcarLidas(@PathVariable String consultaId,
            @Valid @RequestBody ChatDTO.Leitura leitura, Principal principal) {
        chat.marcarLidas(consultaId, principal.getName(), leitura.ateId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping
    public ResponseEntity<ChatDTO.Mensagem> enviar(@PathVariable String consultaId,
            @Valid @RequestBody ChatDTO.Envio envio, Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(chat.enviar(consultaId, principal.getName(), envio.texto()));
    }
}
