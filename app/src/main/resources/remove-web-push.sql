-- Retirer les anciennes clés étrangères vers les bénévoles avant leur gestion par JPA.
DROP TABLE IF EXISTS push_subscription, notification_access, confirmation_delivery;
ALTER TABLE IF EXISTS benevole DROP COLUMN IF EXISTS advise_sent;
ALTER TABLE IF EXISTS benevole DROP COLUMN IF EXISTS date_maj;
ALTER TABLE IF EXISTS evenement DROP COLUMN IF EXISTS notification;
ALTER TABLE IF EXISTS evenement DROP COLUMN IF EXISTS copie;
