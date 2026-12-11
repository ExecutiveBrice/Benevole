package com.wild.corp.service;

import brevo.ApiClient;
import brevo.ApiException;
import brevo.Configuration;
import brevo.auth.ApiKeyAuth;
import brevoApi.TransactionalEmailsApi;
import brevoModel.*;
import com.wild.corp.model.Benevole;
import com.wild.corp.model.Ressources.EmailRessource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
@Slf4j
public class EmailService {

    @Autowired
    BenevoleService benevoleService;

    @Autowired
    ConfigService configService;

    @Value("${BREVO_APIKEY_PRIVATE:}")
    private String brevoApiKey;

    @Value("${BREVO_SENDER_EMAIL:benevole@alod.fr}")
    private String senderEmail;

    public record EnvoiGestion(int total, int acceptes) {}

    public EnvoiGestion sendGestionMessage(EmailRessource email) {
        int acceptes = 0;
        for (Integer benevoleId : email.getTo()) {
            Benevole benevole = benevoleService.findById(benevoleId);
            if (benevole == null || benevole.getEmail() == null || benevole.getEmail().isBlank()) {
                log.warn("E-mail de gestion ignoré : adresse absente pour le bénévole {}", benevoleId);
                continue;
            }

            StringBuilder corpsMessage = new StringBuilder(email.getText());
            if (Boolean.TRUE.equals(email.getRappel())) {
                corpsMessage.append("<br><br>N'oubliez pas que vous vous êtes inscrit en tant que bénévole pour:<br>");
                benevole.getCroisements().stream().forEach(croisement -> {

                    corpsMessage.append(croisement.getStand().getNom().equals("tous") ? "N'importe quel stand" : croisement.getStand().getNom());
                    corpsMessage.append(" - ");
                    corpsMessage.append(croisement.getCreneau().getPlage());
                    corpsMessage.append("<br>");
                });

            }

            corpsMessage.append("<br />");
            corpsMessage.append("Ceci est un mail automatique, veuillez utiliser le contact de cet évènement :");
            corpsMessage.append("<br />");
            corpsMessage.append(benevole.getEvenement().getContact());
            corpsMessage.append(" - ");
            corpsMessage.append(benevole.getEvenement().getContactEmail());
            corpsMessage.append("<br />");
            corpsMessage.append("<br />");
            String eventUrl = configService.getEventUrl(benevole.getEvenement().getId());
            corpsMessage.append("Vous pouvez revenir sur l'application à tous moments : <a href='" + eventUrl + "'>" + eventUrl + "</a>");
            corpsMessage.append("<br />");

            if (sendSingleMessage(List.of(benevole.getEmail().trim()), corpsMessage.toString(),
                    email.getSubject(), benevole.getPrenom(), benevole.getNom())) {
                acceptes++;
            }
        }
        return new EnvoiGestion(email.getTo().size(), acceptes);
    }

    /** Envoie un lien à usage unique ; le jeton n'est jamais écrit dans les logs. */
    public void sendPasswordResetMessage(String email, String resetUrl) {
        String message = "<p>Une demande de réinitialisation de votre mot de passe a été reçue.</p>"
                + "<p><a href='" + resetUrl + "'>Choisir un nouveau mot de passe</a></p>"
                + "<p>Ce lien est valable 30 minutes et ne peut être utilisé qu'une fois.</p>"
                + "<p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>";

        singleMessage(List.of(email), message, "Réinitialisation de votre mot de passe", "", "");
    }

    public void sendAdministratorInvitationMessage(String email, String resetUrl) {
        String message = "<p>Un compte administrateur vient d'être créé pour vous.</p>"
                + "<p><a href='" + resetUrl + "'>Choisir votre mot de passe</a></p>"
                + "<p>Ce lien est valable 30 minutes et ne peut être utilisé qu'une fois.</p>";

        singleMessage(List.of(email), message, "Invitation à administrer l'application", "", "");
    }

    public void singleMessage(List<String> destinataires, String text, String sujet, String prenom, String nom) {
        sendSingleMessage(destinataires, text, sujet, prenom, nom);
    }

    public boolean sendSingleMessage(List<String> destinataires, String text, String sujet, String prenom, String nom) {
        if (destinataires == null || destinataires.isEmpty()) return false;

        if (brevoApiKey == null || brevoApiKey.isBlank()) {
            log.error("BREVO_APIKEY_PRIVATE est absente : l'e-mail ne peut pas être envoyé");
            return false;
        }

        try {
            ApiClient defaultClient = Configuration.getDefaultApiClient();
            ApiKeyAuth apiKey = (ApiKeyAuth) defaultClient.getAuthentication("api-key");
            apiKey.setApiKey(brevoApiKey.trim());

            TransactionalEmailsApi api = new TransactionalEmailsApi(defaultClient);
            SendSmtpEmailSender sender = new SendSmtpEmailSender();
            String adresseExpedition = senderEmail.trim();
            sender.setEmail(adresseExpedition);
            sender.setName("ALOD");
            List<SendSmtpEmailTo> toList = new ArrayList<>();
            destinataires.forEach(destinataire -> {
                SendSmtpEmailTo to = new SendSmtpEmailTo();
                to.setEmail(destinataire);
                toList.add(to);
            });

            SendSmtpEmailReplyTo replyTo = new SendSmtpEmailReplyTo();
            replyTo.setEmail(adresseExpedition);
            replyTo.setName("ALOD");

            SendSmtpEmail sendSmtpEmail = new SendSmtpEmail();
            sendSmtpEmail.setSender(sender);
            sendSmtpEmail.setTo(toList);

            sendSmtpEmail.setHtmlContent(text);

            sendSmtpEmail.setSubject(sujet);
            sendSmtpEmail.setReplyTo(replyTo);

            CreateSmtpEmail response = api.sendTransacEmail(sendSmtpEmail);
            log.info("E-mail accepté par Brevo (messageId : {})", response.getMessageId());
            return true;
        } catch (ApiException e) {
            log.warn("Échec de l'envoi Brevo (code SDK : {})", e.getCode());
            return false;
        } catch (RuntimeException e) {
            log.error("Impossible d'envoyer l'e-mail via Brevo ({})", e.getClass().getSimpleName());
            return false;
        }

    }
}
