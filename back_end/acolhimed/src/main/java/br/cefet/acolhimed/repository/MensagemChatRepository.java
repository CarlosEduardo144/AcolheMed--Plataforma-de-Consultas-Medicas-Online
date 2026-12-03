package br.cefet.acolhimed.repository;

import java.util.List;
import java.time.Instant;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import br.cefet.acolhimed.entity.MensagemChat;

public interface MensagemChatRepository extends JpaRepository<MensagemChat, Long> {
    interface Pendencia {
        String getConsultaId();
        long getQuantidade();
        Long getUltimaId();
        Instant getUltimaEm();
    }

    @Query("""
        select m.consulta.id as consultaId, count(m) as quantidade,
               max(m.id) as ultimaId, max(m.enviadaEm) as ultimaEm
        from MensagemChat m
        where m.lidaEm is null and m.remetente.id <> :usuarioId
          and (m.consulta.paciente.id = :usuarioId or m.consulta.medico.id = :usuarioId)
        group by m.consulta.id
        """)
    List<Pendencia> pendencias(@Param("usuarioId") String usuarioId);

    boolean existsByConsultaIdAndId(String consultaId, Long id);

    @Modifying
    @Query("""
        update MensagemChat m set m.lidaEm = :agora
        where m.consulta.id = :consultaId and m.remetente.id <> :usuarioId
          and m.id <= :ateId and m.lidaEm is null
        """)
    int marcarLidas(@Param("consultaId") String consultaId, @Param("usuarioId") String usuarioId,
                   @Param("ateId") Long ateId, @Param("agora") Instant agora);

    @Query("select max(m.id) from MensagemChat m where m.consulta.id = :consultaId and m.remetente.id = :usuarioId and m.lidaEm is not null")
    Long ultimaMinhaLida(@Param("consultaId") String consultaId, @Param("usuarioId") String usuarioId);

    List<MensagemChat> findByConsultaIdOrderByIdDesc(String consultaId, Pageable pageable);
    List<MensagemChat> findByConsultaIdAndIdLessThanOrderByIdDesc(String consultaId, Long antes, Pageable pageable);
    List<MensagemChat> findByConsultaIdAndIdGreaterThanOrderByIdAsc(String consultaId, Long depois, Pageable pageable);
}
