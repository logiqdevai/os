-- TypeSafe (Jev) classifier as an AI integration; AI proposals to open a ticket from a support message.
ALTER TYPE "IntegrationProvider" ADD VALUE IF NOT EXISTS 'TYPESAFE';
ALTER TYPE "SupportAiSuggestionKind" ADD VALUE IF NOT EXISTS 'TICKET_CREATION';
