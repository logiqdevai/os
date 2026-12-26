-- CreateTable
CREATE TABLE "role_template_overrides" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_template_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_template_override_permissions" (
    "override_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "effect" "PermissionEffect" NOT NULL DEFAULT 'ALLOW',

    CONSTRAINT "role_template_override_permissions_pkey" PRIMARY KEY ("override_id","permission_id")
);

-- CreateIndex
CREATE INDEX "role_template_overrides_role_id_idx" ON "role_template_overrides"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_template_overrides_organization_id_role_id_key" ON "role_template_overrides"("organization_id", "role_id");

-- CreateIndex
CREATE INDEX "role_template_override_permissions_permission_id_idx" ON "role_template_override_permissions"("permission_id");

-- AddForeignKey
ALTER TABLE "role_template_overrides" ADD CONSTRAINT "role_template_overrides_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_template_overrides" ADD CONSTRAINT "role_template_overrides_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_template_override_permissions" ADD CONSTRAINT "role_template_override_permissions_override_id_fkey" FOREIGN KEY ("override_id") REFERENCES "role_template_overrides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_template_override_permissions" ADD CONSTRAINT "role_template_override_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

