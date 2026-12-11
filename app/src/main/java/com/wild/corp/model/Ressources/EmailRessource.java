package com.wild.corp.model.Ressources;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.Set;

@Data
public class EmailRessource {

        @NotEmpty
        Set<@NotNull Integer> to;
        @NotBlank
        String subject;
        @NotBlank
        String text;
        Boolean rappel;

}
