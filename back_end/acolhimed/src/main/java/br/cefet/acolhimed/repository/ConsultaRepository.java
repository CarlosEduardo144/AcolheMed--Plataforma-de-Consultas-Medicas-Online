package br.cefet.acolhimed.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import br.cefet.acolhimed.entity.Consulta;
import br.cefet.acolhimed.entity.Medico;
import br.cefet.acolhimed.entity.Paciente;
import br.cefet.acolhimed.enums.StatusConsulta;

public interface ConsultaRepository extends JpaRepository<Consulta, String> {
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select c from Consulta c where c.id = :id")
        Optional<Consulta> buscarParaEnvioChat(@Param("id") String id);

        Optional<Consulta> findByPaciente(Paciente paciente);

        Optional<Consulta> findByMedico(Medico medico);

        List<Consulta> findByMedicoOrPaciente(Medico medico, Paciente paciente);

        List<Consulta> findByMedicoAndDataHoraBetweenOrderByDataHoraAsc(
                        Medico medico,
                        LocalDateTime inicio,
                        LocalDateTime fim);

        Optional<Consulta> findFirstByPacienteIdAndDataHoraBetweenAndStatus(
                        String pacienteId,
                        LocalDateTime inicio,
                        LocalDateTime fim,
                        StatusConsulta status);

        boolean existsByMedicoAndDataHoraAndStatusNot(Medico medico, LocalDateTime dataHora, StatusConsulta status);

        boolean existsByMedicoAndDataHoraAndStatusNotAndIdNot(
                        Medico medico,
                        LocalDateTime dataHora,
                        StatusConsulta status,
                        String id);
}
