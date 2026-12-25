/**
 * lib/properties/applicationDocuments.ts
 *
 * Files an applicant sends with a rental application. They hold identity and income details: their address is never
 * shown to anyone, and staff open one through a link that lasts two minutes.
 */
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { createUploadSession, verifyAndProcessUpload } from "@/lib/media/centralMediaService";
import { getMediaS3Client } from "@/lib/media-optimizer";
import { leadEvent } from "./leads";
import { PropertyError } from "./units";

export const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 10;
export type ApplicationDocument = { id: string; name: string; at: string };
export const documentsOf = (offer: { documents?: unknown }) => (Array.isArray(offer.documents) ? offer.documents : []) as ApplicationDocument[];
const storage = { createUploadSession, verifyAndProcessUpload };
/** Replaced in tests, where there is no storage. */
export const documentStorage = storage;

async function openApplication(companyId: string, offerId: string, userId: string) {
  const offer = isValidObjectId(offerId) ? await prisma.offerContract.findFirst({ where: { id: offerId, companyId, clientId: userId } }) : null;
  if (!offer) throw new PropertyError("Application not found", 404);
  if (!["Pending", "Accepted"].includes(offer.status)) throw new PropertyError("This application is closed", 409);
  return offer;
}

export async function startDocumentUpload(input: { companyId: string; offerId: string; userId: string; name: string; type: string; size: number }) {
  const offer = await openApplication(input.companyId, input.offerId, input.userId);
  if (documentsOf(offer).length >= MAX_FILES) throw new PropertyError(`You can send up to ${MAX_FILES} files`, 409);
  if (!DOCUMENT_TYPES.includes(input.type)) throw new PropertyError("Send a PDF or a photo (JPG, PNG or WebP)");
  if (!(input.size > 0) || input.size > MAX_BYTES) throw new PropertyError("Files can be up to 10 MB");
  const session = await documentStorage.createUploadSession({
    userId: input.userId, companyId: input.companyId, filename: input.name, category: "document", contentType: input.type, fileSize: input.size,
    metadata: { applicationModule: "PROPERTY_APPLICATIONS", entityType: "OfferContract", entityId: offer.id },
  } as any);
  return { mediaId: session.mediaId, uploadUrl: session.uploadUrl, contentType: session.contentType };
}

export async function finishDocumentUpload(input: { companyId: string; offerId: string; userId: string; mediaId: string }) {
  const offer = await openApplication(input.companyId, input.offerId, input.userId);
  const asset = isValidObjectId(input.mediaId) ? await prisma.mediaAsset.findFirst({ where: { id: input.mediaId, companyId: input.companyId, ownerId: input.userId, entityType: "OfferContract", entityId: offer.id } as any }) : null;
  if (!asset) throw new PropertyError("File not found", 404);
  if (documentsOf(offer).some((d) => d.id === asset.id)) return { offer, document: documentsOf(offer).find((d) => d.id === asset.id)!, repeated: true };
  await documentStorage.verifyAndProcessUpload({ mediaId: asset.id, companyId: input.companyId, userId: input.userId, processVariants: false }).catch(() => {
    throw new PropertyError("The file did not arrive. Please send it again", 409);
  });
  const document: ApplicationDocument = { id: asset.id, name: String((asset as any).originalName || "Document").slice(0, 160), at: new Date().toISOString() };
  const updated = await prisma.offerContract.update({ where: { id: offer.id }, data: { documents: { push: document }, activity: { push: leadEvent("DOCUMENT", document.name, { by: offer.clientName }) as any } } });
  return { offer: updated, document, repeated: false };
}

/** A short-lived link for staff who may see the application. */
export async function documentLink(companyId: string, offer: { documents?: unknown }, documentId: string) {
  const document = documentsOf(offer).find((d) => d.id === documentId);
  const asset = document && (await prisma.mediaAsset.findFirst({ where: { id: document.id, companyId }, select: { storageBucket: true, storageKey: true, mimeType: true } }));
  if (!document || !asset?.storageKey) throw new PropertyError("Document not found", 404);
  const { s3, bucket } = getMediaS3Client() as any;
  const name = document.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: asset.storageBucket || bucket, Key: asset.storageKey, ResponseContentDisposition: `inline; filename="${name}"`, ...(asset.mimeType ? { ResponseContentType: asset.mimeType } : {}) }), { expiresIn: 120 });
}
