import "server-only";

import { randomUUID } from "node:crypto";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import {
  cloudinaryImageUploadUrl,
  publicIdInSponsorFolder,
  signCloudinaryParams,
  sponsorLogoFolder,
  verifyCloudinaryResponseSignature,
} from "@/features/fan/lib/cloudinary-sign";
import { requireCloudinaryUploadConfig } from "@/features/fan/server/goal-clip-env";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import {
  logoConstraintError,
  SPONSOR_LOGO_ALLOWED_FORMATS_PARAM,
  SPONSOR_LOGO_MAX_BYTES,
  SPONSOR_LOGO_TRANSFORMATION,
} from "../lib/logo-config";
import { isAllowedPartnerLogoUrl, partnerLogoDeliveryUrl } from "../lib/urls";
import { destroyCloudinaryImage } from "./cloudinary-image";
import { assertSponsorAdminAuditRateLimit } from "./sponsor-audit";

export { isAllowedPartnerLogoUrl };

export function sponsorLogoUploadConfigured() {
  return Boolean(requireCloudinaryUploadConfig());
}

export function configuredCloudName() {
  return requireCloudinaryUploadConfig()?.cloudName ?? null;
}

async function loadPartner(partnerId: string) {
  const partner = await prisma.partner.findFirst({
    where: { id: partnerId, deletedAt: null },
    select: { id: true, logoPublicId: true, logoUrl: true },
  });
  if (!partner) {
    throw new AppError("NOT_FOUND", "Partner non trovato.", 404);
  }
  return partner;
}

export async function createPartnerLogoUploadSignature(input: {
  actorId: string;
  partnerId: string;
  now?: Date;
}) {
  const config = requireCloudinaryUploadConfig();
  if (!config) {
    throw new AppError("CONFLICT", "Caricamento non configurato.", 409);
  }
  const partner = await loadPartner(input.partnerId);
  const now = input.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    await assertSponsorAdminAuditRateLimit(tx, input.actorId, now);
    const timestamp = Math.floor(now.getTime() / 1000);
    const folder = sponsorLogoFolder(partner.id);
    const publicId = `${folder}/${randomUUID()}`;
    const signature = signCloudinaryParams(
      {
        timestamp,
        public_id: publicId,
        allowed_formats: SPONSOR_LOGO_ALLOWED_FORMATS_PARAM,
        max_file_size: SPONSOR_LOGO_MAX_BYTES,
        transformation: SPONSOR_LOGO_TRANSFORMATION,
      },
      config.apiSecret,
    );
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "UPDATE",
        entityType: "Partner",
        entityId: partner.id,
        metadata: { step: "logo-sign" },
      },
      tx,
    );
    return {
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      timestamp,
      signature,
      publicId,
      folder,
      allowedFormats: SPONSOR_LOGO_ALLOWED_FORMATS_PARAM,
      maxFileSize: SPONSOR_LOGO_MAX_BYTES,
      transformation: SPONSOR_LOGO_TRANSFORMATION,
      uploadUrl: cloudinaryImageUploadUrl(config.cloudName),
    };
  });
}

export async function savePartnerLogo(input: {
  actorId: string;
  partnerId: string;
  publicId: string;
  version: number;
  signature: string;
  bytes: number;
  format: string;
  width?: number;
  height?: number;
  now?: Date;
}) {
  const config = requireCloudinaryUploadConfig();
  if (!config) {
    throw new AppError("CONFLICT", "Caricamento non configurato.", 409);
  }
  const partner = await loadPartner(input.partnerId);
  if (!publicIdInSponsorFolder(partner.id, input.publicId)) {
    throw new AppError("BAD_REQUEST", "Cartella Cloudinary non valida.", 400);
  }
  if (
    !verifyCloudinaryResponseSignature({
      publicId: input.publicId,
      version: input.version,
      signature: input.signature,
      apiSecret: config.apiSecret,
    })
  ) {
    throw new AppError("BAD_REQUEST", "Firma Cloudinary non valida.", 400);
  }
  const constraint = logoConstraintError({
    bytes: input.bytes,
    format: input.format,
    width: input.width,
    height: input.height,
  });
  if (constraint) {
    throw new AppError("BAD_REQUEST", constraint, 400);
  }
  const logoUrl = partnerLogoDeliveryUrl({
    cloudName: config.cloudName,
    version: input.version,
    publicId: input.publicId,
    format: input.format,
  });
  if (!isAllowedPartnerLogoUrl(logoUrl, config.cloudName)) {
    throw new AppError("BAD_REQUEST", "URL Cloudinary non valida.", 400);
  }
  const now = input.now ?? new Date();
  const previousPublicId = partner.logoPublicId;
  const updated = await prisma.$transaction(async (tx) => {
    await assertSponsorAdminAuditRateLimit(tx, input.actorId, now);
    const row = await tx.partner.update({
      where: { id: partner.id },
      data: {
        logoPublicId: input.publicId,
        logoUrl,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logoUrl: true,
        logoPublicId: true,
        websiteUrl: true,
        active: true,
        createdAt: true,
      },
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "UPDATE",
        entityType: "Partner",
        entityId: partner.id,
        metadata: { step: "logo-save" },
      },
      tx,
    );
    return row;
  });

  if (previousPublicId && previousPublicId !== input.publicId) {
    await destroyCloudinaryImage({
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      publicId: previousPublicId,
    });
  }

  return updated;
}
