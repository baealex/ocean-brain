-- Workspaces stay in the combined note list unless the owner opts one out.
ALTER TABLE "Workspace" ADD COLUMN "includedInAll" BOOLEAN NOT NULL DEFAULT true;
