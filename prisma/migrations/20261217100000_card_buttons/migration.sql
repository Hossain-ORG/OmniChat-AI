-- Product / service card main button: on/off and custom text (Settings).
ALTER TABLE "Workspace" ADD COLUMN "productCardButton" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Workspace" ADD COLUMN "productCardButtonText" TEXT;
ALTER TABLE "Workspace" ADD COLUMN "serviceCardButton" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Workspace" ADD COLUMN "serviceCardButtonText" TEXT;
