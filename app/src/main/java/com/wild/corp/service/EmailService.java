package com.wild.corp.service;

import brevo.ApiClient;
import brevo.ApiException;
import brevo.Configuration;
import brevo.auth.ApiKeyAuth;
import brevoApi.TransactionalEmailsApi;
import brevoModel.*;
import com.wild.corp.model.Benevole;
import com.wild.corp.model.Ressources.EmailRessource;
import com.wild.corp.service.QuotaEmailService.QuotaDepasse;
import com.wild.corp.service.QuotaEmailService.Reservation;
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

    @Autowired
    QuotaEmailService quotaEmailService;

    @Value("${BREVO_APIKEY_PRIVATE:}")
    private String brevoApiKey;

    @Value("${BREVO_SENDER_EMAIL:benevole@alod.fr}")
    private String senderEmail;

    public record EnvoiGestion(int total, int acceptes) {}

    public EnvoiGestion sendGestionMessage(EmailRessource email) {
        int total = email.getTo().size();
        Reservation reservation = quotaEmailService.reserver(total);
        int acceptes = 0;
        try {
            for (Integer benevoleId : email.getTo()) {
                if (envoyerAuBenevole(email, benevoleId)) {
                    acceptes++;
                }
            }
            return new EnvoiGestion(total, acceptes);
        } finally {
            quotaEmailService.liberer(reservation, acceptes);
        }
    }

    private boolean envoyerAuBenevole(EmailRessource email, Integer benevoleId) {
        Benevole benevole = benevoleService.findById(benevoleId);
        if (benevole == null || benevole.getEmail() == null || benevole.getEmail().isBlank()) {
            log.warn("E-mail de gestion ignoré : adresse absente pour le bénévole {}", benevoleId);
            return false;
        }

        StringBuilder corpsMessage = new StringBuilder(email.getText());
        if (Boolean.TRUE.equals(email.getRappel())) {
            corpsMessage.append("<br><br>N'oubliez pas que vous vous êtes inscrit en tant que bénévole pour:<br>");
            benevole.getCroisements().forEach(croisement -> {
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
        return envoyerViaBrevo(List.of(benevole.getEmail().trim()), corpsMessage.toString(), email.getSubject());
    }

    /** Envoie un lien à usage unique ; le jeton n'est jamais écrit dans les logs. */
    public void sendPasswordResetMessage(String email, String resetUrl) {
        String message = "<p>Une demande de réinitialisation de votre mot de passe a été reçue.</p>"
                + "<p><a href='" + resetUrl + "'>Choisir un nouveau mot de passe</a></p>"
                + "<p>Ce lien est valable 30 minutes et ne peut être utilisé qu'une fois.</p>"
                + "<p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>";

        sendSingleMessage(List.of(email), message, "Réinitialisation de votre mot de passe", "", "");
    }

    public void sendAdministratorInvitationMessage(String email, String resetUrl) {
        String message = "<p>Un compte administrateur vient d'être créé pour vous.</p>"
                + "<p><a href='" + resetUrl + "'>Choisir votre mot de passe</a></p>"
                + "<p>Ce lien est valable 30 minutes et ne peut être utilisé qu'une fois.</p>";

        envoyerAvecQuota(List.of(email), message, "Invitation à administrer l'application");
    }

    public boolean sendSingleMessage(List<String> destinataires, String text, String sujet, String prenom, String nom) {
        try {
            return envoyerAvecQuota(destinataires, text, sujet);
        } catch (QuotaDepasse e) {
            log.warn("E-mail automatique reporté ou ignoré : {}", e.getReason());
            return false;
        }
    }

    private boolean envoyerAvecQuota(List<String> destinataires, String text, String sujet) {
        if (destinataires == null || destinataires.isEmpty()) return false;

        Reservation reservation = quotaEmailService.reserver(destinataires.size());
        boolean accepte = false;
        try {
            accepte = envoyerViaBrevo(destinataires, text, sujet);
            return accepte;
        } finally {
            quotaEmailService.liberer(reservation, accepte ? destinataires.size() : 0);
        }
    }

    boolean envoyerViaBrevo(List<String> destinataires, String text, String sujet) {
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
